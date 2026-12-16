# Feature map

One file per user-facing feature. Each says what it is, how a family reaches it, how to drive it with Playwright, and what end state proves it.

| Feature           | File                       | Routes                                      |
| ----------------- | -------------------------- | ------------------------------------------- |
| Sign-in and setup | [setup.md](setup.md)       | `/login`, `/setup`, `/family`               |
| Check-in and plan | [plan.md](plan.md)         | `/plan/next/check-in`, `/plan/next`         |
| Shopping and prep | [shopping.md](shopping.md) | `/shopping`, `/prep`                        |
| Ratings           | [ratings.md](ratings.md)   | `/week`, `/tonight`                         |
| Recipes           | [recipes.md](recipes.md)   | `/recipes`, `/recipes/new`, `/recipes/[id]` |

A proof that drives one convenient entry point is incomplete when the feature's file lists others.
