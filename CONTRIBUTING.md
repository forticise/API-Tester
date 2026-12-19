# Contributing to Forticise API Tester

Thank you for helping improve Forticise API Tester.

## Development Workflow

1. Fork the repository and create a branch for your change.
2. Install dependencies with `npm install`.
3. Run the development server with `npm run dev`.
4. Add or update tests in `tests/` for core logic changes.
5. Verify tests, types, and production build before opening a pull request:

```bash
npm run test
npm run lint
npm run build
```

## Guidelines

- Keep core networking, persistence, and UI components cleanly separated.
- Never introduce mandatory paid services, tracking telemetry, or insecure dynamic code execution.
- Clearly document browser limitations (CORS, forbidden headers, storage security).
