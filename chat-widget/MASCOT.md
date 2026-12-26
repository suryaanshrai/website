# Mascot clips for Pratibimb

The widget currently shows one still (`quartz/static/mascot/idle.webp`, cropped from the reference
image; replace it with a clean square export when you have one). The clips below turn the mascot
into a state indicator. Generate them in Google Flow, then wire them up (see "Wiring" at the end).

## Rules that keep the clips interchangeable

- The mascot already sits on a green disc, so every clip is displayed as a circle-cropped video.
  No transparency or chroma keying is needed.
- Use Flow's **Frames to Video** with the still as BOTH the first and the last frame. Every clip
  then starts and ends on the same pose and any state can cut to any other.
- 4 seconds, locked camera, no zoom. Centre-crop to a square.
- Export WebM (VP9) plus an MP4 fallback, 256x256, under 250 KB each:

```bash
ffmpeg -i in.mp4 -vf "crop=ih:ih,scale=256:256" -an -c:v libvpx-vp9 -b:v 0 -crf 36 wave.webm
```

```bash
ffmpeg -i in.mp4 -vf "crop=ih:ih,scale=256:256" -an -c:v libx264 -crf 26 -pix_fmt yuv420p -movflags +faststart wave.mp4
```

## Shared prompt prefix

> Use the attached image as the first and last frame. Flat 2D vector cartoon, thick black outlines,
> identical character: round black glasses, black side-swept hair, black polo, grey trousers, hands
> start in pockets. Locked camera, no zoom, solid lime-green circular background on dark charcoal,
> no text, no extra objects unless stated, smooth motion that returns exactly to the starting pose.
> 4 seconds. Action:

## Clips

| # | File | Shown when | Action text to append |
|---|------|------------|-----------------------|
| 1 | `idle` | launcher, chat header | gentle breathing, one slow blink, slight head sway |
| 2 | `wave` | first visit, panel opens | takes right hand out of pocket, friendly casual wave, smiles wider, hand returns to pocket |
| 3 | `thinking` | model is deciding | right hand to chin, eyes look up and to the side, small head tilt, returns |
| 4 | `searching` | searching the site | pulls out a small notebook, flips two pages quickly while scanning them, puts it away |
| 5 | `talking` | answer is streaming | explains with small open-hand gestures, mouth moving as if speaking, nods once |
| 6 | `celebrate` | resume request sent | quick fist pump then thumbs up, two small sparkles pop beside him, returns |
| 7 | `shrug` | out of scope, fallback, error | both hands out of pockets, palms-up apologetic shrug, sheepish smile, returns |
| 8 | `pointing` | citation or page/selection context | leans slightly and points down to his left with a raised eyebrow, returns |
| 9 | `telescope` | web search | raises a small brass telescope to one eye, scans left to right, lowers it |
| 10 | `sleeping` | rate limited, server down | eyes close, head nods forward, small Z shapes float up, stays asleep |
| 11 | `astronaut` | 404 page | wearing a round glass space helmet, drifts weightlessly and waves, slow rotation |
| 12 | `peek` | landing hero | rises from the bottom edge until eyes show, looks left and right, waves two fingers |
| 13 | `writing` | Blogs index | writes in a notebook with a pen, pauses, taps pen on chin, continues |
| 14 | `gradcap` | Education index | tosses a graduation cap up, catches it, grins |

Generate 1 to 7 first: they cover every chat state. 8 to 10 are refinements. 11 to 14 are for the
rest of the site.

## Wiring (not built yet)

Drop the files in `quartz/static/mascot/` as `<name>.webm` and `<name>.mp4`. The chat already knows
its state: `msg.status` ("Thinking", "Searching ...", "Reading ...", "Writing the answer"),
`msg.behavior` ("fallback", "resume_confirm") and `msg.error`. Mapping those to a clip name and
swapping the `<img>` in the header and launcher for a `<video autoplay muted playsinline>` is the
remaining work. Keep the still as the `poster` and as the `prefers-reduced-motion` fallback.
