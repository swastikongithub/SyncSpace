# SyncSpace: standing rules from the project owner

The owner makes the decisions. The goal is a finished, professional product with its own character, not something that looks AI-made.

## The main rule: use all nine tools, from the first file to the last

The owner chose these nine tools. Use every one of them, at the moments listed below. They shape the work while it is being built, so running them once at the end does not count. If a tool was skipped, the work is not finished.

| # | Tool | Load it as | Use it for |
|---|---|---|---|
| 1 | Karpathy guidelines | `andrej-karpathy-skills:karpathy-guidelines` | All code: think first, change only what is needed, prove that it works |
| 2 | UI UX Pro Max | `ui-ux-pro-max:ui-ux-pro-max` | Forms, states, accessibility, charts |
| 3 | ShaderGradient | npm: `@shadergradient/react` (not a skill) | Slow, living colour on one key surface, such as the first screen |
| 4 | Impeccable | `impeccable:impeccable` | `typeset`, `layout`, `clarify`, `quieter`, `polish`, then `critique` and `audit` |
| 5 | Taste Skill | `taste-skill:design-taste-frontend`, `taste-skill:taste-copywriting` | The finish of each screen, and every word on it |
| 6 | Hallmark | `hallmark:hallmark` | `audit` |
| 7 | Unslop | `unslop:unslop` | Anything that still looks AI-made |
| 8 | GSAP | `gsap-skills:` + `gsap-react`, `gsap-timeline`, `gsap-plugins`, `gsap-scrolltrigger`, `gsap-performance` | All motion. Libraries: `gsap` and `@gsap/react` |
| 9 | Emil Kowalski | `emil:` + `emil-design-eng`, `choreograph`, `gestures`, `interrupt-ui`, `break-ui`, `fix-layout-shift`, `animation-performance`, `improve-animations` | How it feels to use |

### When to use each one

| Moment | Load |
|---|---|
| Before any code | Karpathy |
| Before a screen | UI UX Pro Max |
| While building a screen | Taste Skill (design, then copywriting), Impeccable `typeset` and `layout`, `emil-design-eng` for shared parts, ShaderGradient on the surface chosen for it |
| When something moves | The GSAP skills that fit, then `choreograph` or `gestures`, then `interrupt-ui` |
| When the screen works | Impeccable `critique` and `audit`, Hallmark `audit`, Unslop, `break-ui`, `fix-layout-shift`. Fix what they find |
| Before a commit | Review your own diff: correctness, errors, edge cases, all states, keyboard, tests. If something moves, also `animation-performance` and `improve-animations` |

### How to use them

1. **Load the real skill with the Skill tool** and follow what it says. Never work from memory of it. Load it again after a restart or after the conversation was compacted.
2. **Never say you used a skill that you did not load.**
3. If a skill is missing, stop, name it, and give the owner the command to install it. Do not replace it with something similar.
4. Load one skill at a time, use it, write its decisions down, then load the next. All of them together do not fit in one conversation.
5. Helper agents may be used for this. The main conversation leads and checks; a helper takes 2 or 3 screens, loads the skills itself, and reports in 15 lines or fewer, naming the skills it really loaded. Give every helper these rules.
6. Fix what a skill finds, or write one line on why not.
7. A tool may be marked "not needed" only when the work gives it nothing to act on, for example Hallmark on a change with no screen. Give the reason. "To save time" is not a reason.
8. `emil:review-animations` can only be started by the owner. Remind them to run it when a stage with motion is ready.

### When skills disagree

Order of authority: the owner's latest message, then the project's own documents, then the skills.

Once the owner approves a look, skills make it finer and never replace it: no new palette, font, theme or art direction. All motion stays in GSAP. When an Emil skill describes another animation library, keep its principle and build it in GSAP. Skip skill advice that would change the stack.

## While building

- Work on one stage at a time. Show how each check was met, then wait for the owner's approval.
- Never invent users, reviews, numbers, logos or results. Test data must be clearly fake.
- Ask before adding a dependency the owner has not named. Check that the ShaderGradient, `three` and React versions fit together before installing.
- Never commit secrets. Never put an AI tool's name, a co-author line or a session link in a commit.

## A screen is finished when

- [ ] It lines up at 360, 390, 820, 1366 and 1440 px
- [ ] Loading, empty, error and offline states work
- [ ] It works with the keyboard alone, focus is always visible, and text contrast is at least 4.5 to 1
- [ ] Every animation can be interrupted, and reduced motion is respected
- [ ] It is quick on a slow phone, and nothing jumps while loading
- [ ] A first-time visitor knows what to do next, in plain words
- [ ] With the name covered, it could not be mistaken for another website
- [ ] It was opened in a real browser and looked at, on a phone size and a computer size

## End every stage with this report

A stage without it is not done. List all nine tools, and be honest about any that were not used.

| Tool | Loaded? | Used on | What it found | What changed |
|---|---|---|---|---|
