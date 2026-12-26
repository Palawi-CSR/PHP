"""Create a PHP Office sign-in account, or reset its password. Use it to make the first admin.

Run from the backend/ folder (it uses the database in the root .env):
    python scripts/create_user.py --admin --name "Your Name" --email you@example.org
    python scripts/create_user.py --name "Staff Name" --email staff@example.org      # an employee
    python scripts/create_user.py --email you@example.org --reset-password

The password is asked for twice and never shown or stored in plain text. After the first admin
exists, add other people from the Users screen in PHP Office instead.
"""

import argparse
import asyncio
import getpass
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from pymongo import AsyncMongoClient  # noqa: E402

from app.core.config import get_settings  # noqa: E402
from app.db.collections import APP_USERS  # noqa: E402
from app.services import auth  # noqa: E402


def ask_password() -> str:
    while True:
        password = getpass.getpass("Password: ")
        try:
            auth.check_password_rules(password)
        except ValueError as exc:
            print(exc)
            continue
        if getpass.getpass("Password again: ") == password:
            return password
        print("The two passwords are different. Try again.")


async def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--email", required=True)
    parser.add_argument("--name", help="Full name (for a new account)")
    parser.add_argument("--admin", action="store_true", help="Make the account an Admin (default: Employee)")
    parser.add_argument("--reset-password", action="store_true", help="Set a new password for an existing account")
    args = parser.parse_args()

    settings = get_settings()
    client = AsyncMongoClient(settings.mongodb_uri)
    db = client[settings.mongodb_db_name]
    try:
        await auth.ensure_indexes(db)
        email = auth.normalise_email(args.email)
        existing = await db[APP_USERS].find_one({"email": email}, {"id": 1, "role": 1})
        if args.reset_password:
            if existing is None:
                sys.exit(f"No account with {email}.")
            await auth.set_password(db, existing["id"], ask_password())
            print(f"Password changed for {email} ({existing['role']}).")
            return
        if existing is not None:
            sys.exit(f"{email} already has an account ({existing['role']}). Use --reset-password to change its password.")
        if not args.name:
            sys.exit("Give the person's name with --name.")
        role = "Admin" if args.admin else "Employee"
        user = await auth.create_user(db, args.name, email, role, ask_password())
        print(f"Created {role} account for {user['name']} <{user['email']}> in {settings.mongodb_db_name}.")
    finally:
        await client.close()


if __name__ == "__main__":
    asyncio.run(main())
