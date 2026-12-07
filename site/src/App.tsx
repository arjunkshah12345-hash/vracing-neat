import type { ReactNode } from "react";

import { AsciiBox } from "@/components/ascii/ascii-box";
import { AsciiCharsProvider } from "@/components/ascii/ascii-chars";
import { BarChart } from "@/components/dithercn/bar-chart";
import { Contours } from "@/components/dithercn/contours";
import { DitherNumber } from "@/components/dithercn/dither-number";
import { DitherText } from "@/components/dithercn/dither-text";
import { Divider } from "@/components/dithercn/divider";
import { LineChart } from "@/components/dithercn/line-chart";
import { StatCard } from "@/components/dithercn/stat-card";
import { FrameLab } from "@/components/frame-lab";
import { GradientText } from "@/components/gradient-text";
import { GrainGradient } from "@/components/grain-gradient";
import { NetworkGraph } from "@/components/network-graph";
import { Badge } from "@/components/ui/badge";
import { Kbd } from "@/components/ui/kbd";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import metrics from "@/data/metrics.json";
import network from "@/data/network.json";
import race from "@/data/race.json";

export const REPO = "https://github.com/arjunkshah12345-hash/vracing-neat";
const media = (f: string) => `${import.meta.env.BASE_URL}media/${f}`;
const clock = (s: number) =>
  `${Math.floor(s / 60)}:${(s % 60).toFixed(2).padStart(5, "0")}`;

const laps = race.lapsNeat.map((t, i) => ({
  lap: `Lap ${i + 1}`,
  neat: t,
  rival: race.lapsRival[i],
}));
const stages = [
  { key: "four", label: "1 · learn to drive", range: "gen 1–70" },
  { key: "fast33", label: "2 · price every tick", range: "gen 71–270" },
  { key: "solo202", label: "3 · time trial vs real rival", range: "gen 271–420" },
];
const last = metrics[metrics.length - 1];
const hidden = network.nodes.filter((n) => n.type === "hidden").length;

function Section({
  id,
  index,
  title,
  kicker,
  children,
}: {
  id: string;
  index: string;
  title: string;
  kicker: ReactNode;
  children: ReactNode;
}) {
  return (
    <section id={id} className="mx-auto w-full max-w-[120ch] px-[2ch] py-16">
      <div className="mb-8 flex flex-col gap-3">
        <span className="text-muted-foreground">
          [{index}] <span className="text-primary">{id}</span>
        </span>
        <DitherText as="h2" fill="gradient" className="text-3xl font-bold md:text-4xl">
          {title}
        </DitherText>
        <p className="max-w-[78ch] text-secondary-foreground">{kicker}</p>
      </div>
      {children}
    </section>
  );
}

function Video({ src, label, poster }: { src: string; label: string; poster?: string }) {
  return (
    <AsciiBox width={100} fluid title={label} tone="primary" className="w-full">
      <video
        src={media(src)}
        controls
        muted
        playsInline
        preload="metadata"
        poster={poster ? import.meta.env.BASE_URL + poster : undefined}
        className="block w-full bg-black"
        aria-label={label}
      />
    </AsciiBox>
  );
}

export default function App() {
  return (
    <AsciiCharsProvider chars={{}}>
      <header className="sticky top-0 z-20 border-b border-border bg-background/90 backdrop-blur">
        <nav className="mx-auto flex max-w-[120ch] flex-wrap items-center gap-x-[3ch] gap-y-1 px-[2ch] py-2">
          <a href="#top" className="font-bold text-primary">
            vracing-neat
          </a>
          {["race", "brain", "evolution", "frames", "method", "run"].map((s) => (
            <a key={s} href={`#${s}`} className="text-muted-foreground hover:text-primary">
              {s}
            </a>
          ))}
          <a href={REPO} className="ml-auto text-primary hover:underline">
            [ github ]
          </a>
        </nav>
      </header>

      <main id="top">
        {/* Hero */}
        <div className="relative isolate overflow-hidden border-b border-border">
          <GrainGradient
            className="absolute inset-0 -z-20 opacity-60"
            colors={["#0b0f0c", "#13251a", "#39ff6a", "#0e1512"]}
            speed={0.35}
            grain={0.6}
          />
          <Contours className="absolute inset-0 -z-10 opacity-25" lines={18} />
          <div className="mx-auto flex max-w-[120ch] flex-col gap-8 px-[2ch] pt-20 pb-16">
            <div className="flex flex-wrap gap-2">
              <Badge>NEAT</Badge>
              <Badge variant="secondary">cloud-trained</Badge>
              <Badge variant="outline">vracing.vercel.app</Badge>
              <Badge variant="ghost">MIT</Badge>
            </div>
            <h1 className="max-w-[24ch] text-4xl leading-tight font-bold md:text-6xl">
              A{" "}
              <GradientText
                kind="mesh"
                colors={["#39ff6a", "#8fe6aa", "#f4fff7"]}
                className="font-bold"
              >
                65-neuron
              </GradientText>{" "}
              network beat the game's AI on its own track.
            </h1>
            <p className="max-w-[70ch] text-lg text-secondary-foreground">
              NEAT evolved a driver for 420 generations on cloud sandboxes, then raced{" "}
              <span className="text-primary">{race.rivalName}</span> live on the
              deployed game: four laps of {race.track}, first place by 4.23 seconds.
            </p>
            <div className="grid grid-cols-1 gap-[2ch] sm:grid-cols-2 [&>*]:min-w-0">
              <div className="flex flex-col">
                <span className="text-muted-foreground">NEAT · 1st</span>
                <DitherNumber className="max-sm:text-6xl" value={race.totalNeat} size="xl" format={{ minimumFractionDigits: 2 }} suffix="s" />
                <span className="text-primary">{clock(race.totalNeat)} on the race clock</span>
              </div>
              <div className="flex flex-col opacity-60">
                <span className="text-muted-foreground">{race.rivalName} · 2nd</span>
                <DitherNumber className="max-sm:text-6xl" value={race.totalRival} size="xl" format={{ minimumFractionDigits: 2 }} suffix="s" accent="none" />
                <span>{clock(race.totalRival)}</span>
              </div>
            </div>
            <div className="flex flex-wrap gap-[2ch]">
              <a href="#race" className="bg-primary px-[2ch] py-1 font-bold text-primary-foreground">
                watch the race →
              </a>
              <a href={REPO} className="border border-primary px-[2ch] py-1 text-primary">
                read the code
              </a>
            </div>
          </div>
        </div>

        <Section
          id="race"
          index="01"
          title="The race"
          kicker={
            <>
              Recorded in Firefox on a CPU-only cloud VM, playing the real site. The site's own
              results screen reads <span className="text-primary">"1st place!"</span>. Capture ran
              with the game clock slowed 25× for the software renderer, then retimed to race speed.
            </>
          }
        >
          <Video src="gameplay.mp4" label="gameplay · amber woods · 4 laps" poster="frames/f34.jpg" />
          <div className="mt-10 grid grid-cols-1 items-start gap-10 lg:grid-cols-[auto_minmax(0,1fr)] [&>*]:min-w-0">
            <div className="overflow-x-auto">
            <Table widths={[9, 11, 15, 9]}>
              <TableHeader>
                <TableRow>
                  <TableHead>lap</TableHead>
                  <TableHead>NEAT</TableHead>
                  <TableHead>{race.rivalName}</TableHead>
                  <TableHead>gap</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {laps.map((l) => (
                  <TableRow key={l.lap}>
                    <TableCell>{l.lap}</TableCell>
                    <TableCell className="text-primary">{clock(l.neat)}</TableCell>
                    <TableCell>{clock(l.rival)}</TableCell>
                    <TableCell className="text-primary">-{(l.rival - l.neat).toFixed(2)}</TableCell>
                  </TableRow>
                ))}
                <TableRow>
                  <TableCell>total</TableCell>
                  <TableCell className="font-bold text-primary">{clock(race.totalNeat)}</TableCell>
                  <TableCell>{clock(race.totalRival)}</TableCell>
                  <TableCell className="font-bold text-primary">
                    -{(race.totalRival - race.totalNeat).toFixed(2)}
                  </TableCell>
                </TableRow>
              </TableBody>
            </Table>
            </div>
            <BarChart
              data={laps}
              x={(d) => d.lap}
              series={[
                { label: "NEAT", value: (d) => d.neat, color: "ink" },
                { label: race.rivalName, value: (d) => d.rival, color: "grey" },
              ]}
              height={220}
              legend
              tooltip
              format={{ maximumFractionDigits: 2 }}
            />
          </div>
        </Section>

        <Divider className="mx-auto max-w-[120ch]" />

        <Section
          id="brain"
          index="02"
          title="Watch it think"
          kicker={
            <>
              Every simulation tick was logged from inside the game's race worker. The activations
              on the right were recomputed from the logged inputs and matched the controls the car
              actually sent on all {race.validation.checked.toLocaleString()} checked ticks.
            </>
          }
        >
          <Video src="race-and-network.mp4" label="race + live activations" poster="frames/poster-brain.jpg" />
          <div className="mt-10 grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_32ch] [&>*]:min-w-0">
            <AsciiBox width={80} fluid title="the champion · gen 420" tone="primary" className="w-full min-w-0">
              <div className="p-[1ch]">
                <NetworkGraph />
              </div>
            </AsciiBox>
            <div className="flex flex-col gap-4 text-secondary-foreground">
              <p>
                48 inputs: speed, heading, lane offset, boost left, the last controls, and the road
                ahead sampled at eight distances from 5 to 160 m. Four outputs: throttle, brake,
                steer, boost.
              </p>
              <p>
                Evolution kept the inputs it needed and wired {hidden} hidden neurons between them.
                Solid lines excite, dashed lines inhibit; hover a neuron to isolate its wiring.
              </p>
            </div>
          </div>
        </Section>

        <Section
          id="evolution"
          index="03"
          title="420 generations"
          kicker="Three training stages, each starting from the last stage's champion. Each stage scores fitness differently, so compare within a stage, not across."
        >
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4 [&>*]:min-w-0">
            <StatCard label="generations" value={metrics.length} trend={metrics.filter((_, i) => i % 20 === 0).map((m) => m.g)} />
            <StatCard label="neurons" value={last.nodes} trend={metrics.filter((_, i) => i % 20 === 0).map((m) => m.nodes)} />
            <StatCard label="connections" value={last.edges} trend={metrics.filter((_, i) => i % 20 === 0).map((m) => m.edges)} />
            <StatCard label="species" value={last.species} trend={metrics.filter((_, i) => i % 20 === 0).map((m) => m.species)} />
          </div>
          <div className="mt-10 grid grid-cols-1 gap-8 lg:grid-cols-3 [&>*]:min-w-0">
            {stages.map((s) => {
              const rows = metrics.filter((m) => m.stage === s.key);
              return (
                <div key={s.key} className="flex flex-col gap-2">
                  <span className="text-primary">{s.label}</span>
                  <span className="text-muted-foreground">{s.range} · best and mean fitness</span>
                  <LineChart
                    data={rows}
                    x={(d) => d.g}
                    series={[
                      { label: "best", value: (d) => d.best, color: "ink" },
                      { label: "mean", value: (d) => d.mean, color: "grey" },
                    ]}
                    height={180}
                    markers="last"
                    tooltip
                  />
                </div>
              );
            })}
          </div>
          <div className="mt-10">
            <Video src="network-evolution.mp4" label="the network over 420 generations" poster="frames/poster-evolution.jpg" />
          </div>
        </Section>

        <Divider className="mx-auto max-w-[120ch]" />

        <Section
          id="frames"
          index="04"
          title="Frame lab"
          kicker={
            <>
              Five frames from the winning recording, dithered in your browser with{" "}
              <a className="text-primary underline" href="https://ditherkit.vercel.app">ditherkit</a>.
              Pick an algorithm and a palette.
            </>
          }
        >
          <FrameLab />
        </Section>

        <Section
          id="method"
          index="05"
          title="How it got there"
          kicker="Everything ran on Vercel Sandbox VMs: training, the rival, the browser, the renders."
        >
          <ol className="grid grid-cols-1 gap-6 md:grid-cols-2 [&>*]:min-w-0">
            {[
              ["The simulator is the game", "The race engine is the site's own client code, loaded in Node. The policy sees the same 48 observations the browser builds, with the same one-tick control delay, at 60 Hz."],
              ["NEAT, in three stages", "Stage 1 learns to finish four laps. Stage 2 prices every tick so faster laps dominate fitness. Stage 3 is a pure time trial, about 14 generations a minute."],
              ["Train against the real rival", "The first live race was lost by under 1%. Kimi K3.1 Pro ships as a WebAssembly program; run in Node with the site's own loader, it matched the live race lap for lap, so candidates were re-ranked against it."],
              ["Drive inside the race worker", "A CPU-only browser renders about 1.4 fps, far too slow for per-tick control from the page. The policy runs inside the site's simulation worker on every tick instead, with the worker clock slowed. Physics, rival and rendering are untouched."],
              ["Record on a CPU", "Chromium on SwiftShader drew the HUD but not the 3D scene. Firefox with Mesa lavapipe drew everything, so the final capture is Firefox with the game clock slowed 25×, retimed afterwards."],
              ["Honest caveats", "One track, one rival build, one winning live race. The site's agents retrain, so a newer rival may be faster. Network writes were blocked: the recorder only made GET requests."],
            ].map(([title, body], i) => (
              <li key={title}>
                <AsciiBox width={56} fluid title={`0${i + 1}`} className="h-full w-full">
                  <div className="flex flex-col gap-2 px-[1ch] py-[0.5lh]">
                    <span className="font-bold text-primary">{title}</span>
                    <span className="text-secondary-foreground">{body}</span>
                  </div>
                </AsciiBox>
              </li>
            ))}
          </ol>
        </Section>

        <Section
          id="run"
          index="06"
          title="Run it"
          kicker="Node 20+, ffmpeg and Python with Pillow. Training is single-threaded per seed; run seeds in parallel."
        >
          <AsciiBox width={100} fluid title="terminal" tone="primary" className="w-full">
            <pre className="overflow-x-auto px-[1ch] py-[0.5lh] text-secondary-foreground">{`git clone ${REPO}
cd vracing-neat
# create game/vendor/factories.mjs first (see game/vendor/README.md)
node model/train.mjs --init runs/winner/checkpoint.json --adapter model/solo.mjs \\
  --track red-mesa --laps 4 --maxTicks 9500 --out runs/mine \\
  --generations 150 --population 120 --episodes 1 --seed 202
python3 model/video.py runs/mine runs/mine/evolution.mp4 --fps 30 --target-seconds 24
cd capture && npm ci && npx playwright install firefox
xvfb-run -a node record.mjs --checkpoint ../runs/mine/best.json --track red-mesa \\
  --browser firefox --headed --slow 25 --timeout 5000 --out ../runs/live --strict`}</pre>
          </AsciiBox>
          <p className="mt-6 text-muted-foreground">
            <Kbd>node capture/record.mjs --help</Kbd> lists every recorder flag. The README has the rest.
          </p>
        </Section>
      </main>

      <footer className="border-t border-border">
        <div className="mx-auto flex max-w-[120ch] flex-wrap justify-between gap-2 px-[2ch] py-6 text-muted-foreground">
          <span>MIT · built with dithercn, ascii/cnlibs, gradients.sh and ditherkit</span>
          <a href={REPO} className="text-primary">
            {REPO.replace("https://", "")}
          </a>
        </div>
      </footer>
    </AsciiCharsProvider>
  );
}
