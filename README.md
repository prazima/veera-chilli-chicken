# Veera's Chilli Chicken — QR Self Ordering

A responsive React + Vite self-ordering website for the menu in the supplied poster.

## Included
- Customer menu with the poster image and the seven supplied menu/price entries.
- Cart with quantity controls and automatic total calculation.
- Checkout with customer name, 10-digit phone number, and Cash or UPI-at-counter selection.
- Order confirmation number and status polling.
- Shop dashboard at `/admin` with order status controls.
- Printable customer QR code page at `/qr`.
- Supabase SQL schema for shared multi-device ordering and admin authentication.
- Demo mode when Supabase credentials are not configured (demo orders are local to that browser only).

## 1. Run locally
Install Node.js 20+ (or a current LTS release), then:

```bash
npm install
npm run dev
```

Open the local URL printed by Vite. To test the admin screen, open `/admin`.
To print a QR code, open `/qr`.

## 2. Connect Supabase for real QR ordering
Demo mode stores orders in the current browser only. For customers scanning the QR on their own phones to send orders to the shop owner's device, connect a shared Supabase project:

1. Create a project at https://supabase.com.
2. In Supabase → SQL Editor, run the complete `supabase/schema.sql` file.
3. In Supabase → Project Settings → API, copy the Project URL and `anon` public key.
4. Copy `.env.example` to `.env` and fill in:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
5. In Supabase → Authentication → Users, create a staff login.
6. In Supabase SQL Editor, set that user's admin role (replace the email):
   ```sql
   update auth.users
   set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || '{"role":"admin"}'::jsonb
   where email = 'owner@example.com';
   ```
   Sign out and sign in again after changing the role.
7. Restart the app: `npm run dev`.

The customer website calls the `place_order` database function. It calculates prices from the database, so browser-submitted prices are not trusted. The admin dashboard uses Supabase Auth and row-level security.

## 3. Deploy and print the real QR
Deploy the Vite app to a static host such as Vercel or Netlify and add the same two environment variables in the hosting dashboard. Set the production build command to `npm run build` and output directory to `dist`.

After deployment:
1. Open `https://YOUR-LIVE-DOMAIN/qr`.
2. Print the QR code.
3. Place it on the cart.
4. Customers scan it and order from their own phones.
5. Keep the shop owner's `/admin` dashboard open to receive orders.

Use the deployed domain in the QR code. A QR generated from `localhost` or a local network URL will not work for customers outside that network.

## Important notes
- UPI selection currently means “pay by UPI at the counter”; it does not automatically collect or verify online payments. Add a payment gateway only if you want online prepaid orders.
- The supplied poster lists the prices used here: Chilli Chicken 100 g ₹60, 250 g ₹150, 500 g ₹300; Lolly Pop 2P ₹50; Leg Piece ₹60; காடை 1P ₹80; Dragon Chicken 100 g ₹70.
- Update menu prices in both `src/data.js` and `supabase/schema.sql` if prices change.
- This is a starter implementation. Before public launch, test with a few sample orders and keep the Supabase service-role key private (never put it in a VITE_ variable or browser code).
