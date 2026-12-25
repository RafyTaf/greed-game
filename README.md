# GREED — Push-Your-Luck Daily Trivia

A fast, tactile push-your-luck daily browser game built with Vite, React, TypeScript, and Web Audio API.

- **Play Live:** https://rafytaf.github.io/greed-game/
- **Core Loop:** Name valid answers as fast as you can before the 45-second timer runs out. Rarer answers pay dramatically more (Common +100 → Legendary +1,500), and streaks unlock up to a 2.0× multiplier. Cash out anytime — one wrong guess wipes your unbanked pot.
- **Fair Typo Matching:** Close misspellings (including first-letter typos like `Kroatia → Croatia`) prompt a quick Enter-to-confirm without busting; duplicates warn without busting; known false-positive confusables (like `Lagos` or `Portland` in Countries) bust cleanly.
- **8 Verified Databases:** 2,312 real entries and 3,270 aliases across Countries, Dog Breeds, Chemical Elements, World Cities, Musical Instruments, Sports, Wild Animals, and Fruits/Vegetables/Herbs.

## Local Development

```bash
npm install
npm test
npm run dev
```
