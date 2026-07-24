# lib/ubyport — blocked

The UNL generator and web-service client are **intentionally not implemented**.

They require the official Ubyport v2 specification (Příloha 3) and web-service
docs, pinned as `lib/ubyport/SPEC.md` — task **0.8** in `IMPLEMENTATION_PLAN.md`
(human task: email reguby@pcr.cz per the operating rules).

Per CLAUDE.md: **do not guess the format**. If SPEC.md is missing, stop and ask
the human to supply the official document. Until then the UNL export surface in
the dashboard stays disabled with an explanatory message.
