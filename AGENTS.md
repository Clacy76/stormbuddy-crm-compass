<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->

- The app is a standalone, in-memory CRM demo under /dashboard (/ redirects there); demo state lives in React context, no backend — keep it self-contained.
- CRM records (leads, jobs, clients, calendar, vendors, messages) persist as one JSON row in crm_state, loaded on open and debounced-saved; why: keeps screens unchanged while making data durable.
