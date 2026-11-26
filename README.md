# Pitchline

Pitchline is a timing-belt calculator and pulley generator for FTC and FRC teams. It solves center distance, matches a belt to a target center, shows both pulleys with the wrapped belt, and exports a solid.

Standards:

| Standard | Pitch | Outside diameter | Tooth |
| --- | --- | --- | --- |
| GT2 2 mm | 2 mm | `PD − 0.508 mm` | 1.11 mm belt-tooth circle, 0.75 mm deep, 0.30 mm tip round |
| GT2 3 mm | 3 mm | `PD − 0.762 mm` | REV circular pocket, 1.17 mm radius, 1.14 mm deep. Flange is `PD + 4 mm` |
| HTD 5M | 5 mm | `PD − 1.143 mm` | 3.05 mm opening, 2.06 mm deep, 0.86 mm root diameter |

`PD = teeth × pitch / π`. Any tooth count from 8 to 120 uses the same formulas. Bores include round shafts, REV 5 mm hex, ½ inch hex, MAXHex, and an 8 mm REX.

## Run it

Node.js 20 or newer.

```bash
npm ci
npm run dev
```

Open http://localhost:3000.

Check the geometry without starting the site:

```bash
npx tsx scripts/self-check.ts
```

## Production

```bash
npm run build
npm start
```

The server listens on port 3000. Set `PORT` to change it.

STEP and STL export run OpenCASCADE on the server. The first export after a process starts loads a 50 MB WebAssembly file and can take about a minute. Later exports are faster. The STEP file is AP214, in millimetres, with the shaft on Z.

Host this as a long-running Node process. The OpenCASCADE file is too large for a small serverless function, so a Vercel Hobby deploy will not export CAD reliably. Docker is the portable setup:

```bash
docker build -t pitchline .
docker run --rm -p 3000:3000 pitchline
```

Give the container at least 1 GB of RAM.

## What a team edits

- Belt and pulley catalogs live in `src/lib/cad-math/standards.ts`.
- Tooth shapes live in `src/lib/cad-math/profile.ts`.
- Center-distance math lives in `src/lib/cad-math/belt.ts`.
- STEP and STL writing lives in `src/lib/exporters/occt-solid.ts` and is called by `POST /api/cad`.

A downloaded pulley is a starting solid. Check the tooth fit on a printed or machined part before it goes on a robot.
