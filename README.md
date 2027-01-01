# NovaCart - E-Commerce Web Application

## Requirements
- Node.js 18 or newer
- MongoDB Atlas account (or local MongoDB)

## Run locally
1. Extract the ZIP and open the `E-Commerce-App` folder in VS Code.
2. Open a terminal in that folder and run:
   `npm install`
3. Rename `.env.example` to `.env`.
4. In `.env`, add your MongoDB connection string and change `JWT_SECRET`.
5. Set `ADMIN_EMAIL` and `ADMIN_PASSWORD` for your admin login.
6. Run `npm start`.
7. Open http://localhost:5000

## Included
- Responsive storefront and product search
- Cart and checkout
- User registration/login with JWT
- Admin-only product creation, editing and deletion APIs
- Order history and admin order status updates
- MongoDB models and sample products

## Important
- The `.env` file is intentionally not included. Never upload database credentials or JWT secrets to GitHub.
- Admin account is created automatically on first run using `ADMIN_EMAIL` and `ADMIN_PASSWORD`.
- This is a learning/demo project. Before real production use, add stronger validation, payment gateway integration, transactional stock updates, rate limiting, and security hardening.
