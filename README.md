# SMPL Team Hub

Build a simple internal web app called "SMPL ERP" for SMPL, a small online clothing company selling basics (T-shirts, long sleeves, hoodies, socks). It is for SMPL staff only and is a sandbox prototype with sample data.

Build only this:

1. Email and password login.

2. Five demo accounts with one role each: Admin, Sales, Purchasing, Warehouse, Finance. Show the user's full name and role in the header.

3. A left sidebar with these sections: Dashboard, Products, Inventory, Suppliers & Purchasing, Sales Orders, Warehouse, Customers, Finance, Users & Roles. Every page except Dashboard shows a plain "Coming soon" message. Dashboard shows a welcome message only.

4. Users & Roles page (Admin only): list users with name, email and role.

Store roles in a separate table from user profiles. Store only full name and email in profiles.

Design: simple, clean, professional. White background, soft gray surfaces, charcoal text, one navy accent, generous spacing.

Do not include: customer login, payments, sample products, charts, notifications or any extra features.

This project was built with [Lovable](https://lovable.dev).

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/3ac878ca-8f24-4dd6-a8e8-71e7d9b32396).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
