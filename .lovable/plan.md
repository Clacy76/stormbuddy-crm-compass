# Super-admin access audit (read-only)

Nothing was changed. No secrets, passwords or emails were touched.

1. **Purpose:** A real multi-tenant roofing CRM. It runs on a live backend with database row-level security. It is not a static marketing site or demo, though there is an isolated QXO sandbox mode.
2. **Super admin exists: yes.**
   - **Global admin:** the `platform_roles` table, with roles `super_admin` or `partner` (partners get read-only analytics). The database checks it through `is_super_admin()`. Users can only read their own row.
   - **Company admin:** separate. It comes from `company_members.role` (owner/office/etc.) and only applies inside that company.
   - **"Preview as" picker:** owner-only and display-only. It grants nothing.
   - **Server check:** admin data and actions go through server functions that require sign-in (`requireSupabaseAuth`) and check the caller's role in the database (`manage_platform_access`). Hiding buttons on the page is cosmetic only.
3. **Routes:** sign-in is `/auth`, the admin page is `/super-admin` (also `/super-admin/sandbox` and `/super-admin/wishbox`). They sit behind the sign-in gate.
4. **Owner account:** **confirmed** from the database. There is exactly one `super_admin` row. It belongs to profile "Curtis Lacy" (`mrlacystoyotas@gmail.com`), granted 2026-11-06. `clacy@tothpros.com` has no login and no role. I couldn't read the login system's own user list (no permission), so the email shown comes from the profile record.
5. **Files:** `src/routes/auth.tsx`, `src/routes/_authenticated/route.tsx`, `src/routes/_authenticated/super-admin.tsx`, `super-admin_.sandbox.tsx`, `super-admin_.wishbox.tsx`, `src/lib/platform-admin.functions.ts`, `drizzle/migrations/0047_platform_super_admin.sql`, `0048_platform_operational_controls.sql`, `0054_qxo_partner_sandbox.sql`.
6. **Gaps and smallest fixes:**
   - **Passwords:** can't be retrieved. "Forgot password" on `/auth` sends a secure reset link (to `/reset-password`).
   - **Adding admins:** only for existing verified logins. A super admin enters their email on `/super-admin`. There is no email invite for admins: the person signs up first, then you grant access. The last super admin can't be removed.
   - **Single point of failure:** only one super admin exists. Smallest fix: have a second trusted person create their own login, then grant them access on `/super-admin`. No code change needed.
   - **No shared passwords, and no auth changes needed.**
