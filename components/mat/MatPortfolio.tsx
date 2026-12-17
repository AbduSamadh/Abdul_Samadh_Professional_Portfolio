'use client';

// Home page: the portfolio as a robot competition table. The 3D scene lives in scene.ts; this
// component owns the page around it (name, scoreboard, program strip, mission buttons, reading panel).
import { useEffect, useRef, useState } from 'react';
import '@fontsource-variable/archivo/wdth.css';
import '@fontsource/jetbrains-mono/500.css';
import { person } from '@/content/site';
import { missions, tour, type MissionId } from '@/content/mat';
import { asset, SUMMARY } from '@/lib/asset';
import type { MatScene } from './scene';
import Panel from './Panel';
import s from './mat.module.css';

const PORTRAIT = asset('/assets/portrait.jpg');

export default function MatPortfolio() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const sceneRef = useRef<MatScene | null>(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [program, setProgram] = useState<{ blocks: string[]; on: number }>({ blocks: [], on: -1 });
  const [stats, setStats] = useState({ done: [] as MissionId[], cm: 0, seconds: 0 });
  const [open, setOpen] = useState<{ id: MissionId; stop?: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const touring = useRef(false);

  useEffect(() => {
    let cancelled = false;
    const canvas = canvasRef.current;
    if (!canvas) return;
    (async () => {
      try {
        // The mat is printed onto a canvas texture, so its fonts must be loaded first.
        await Promise.all([
          document.fonts.load("700 56px 'Archivo Variable'"),
          document.fonts.load("500 40px 'JetBrains Mono'"),
        ]).catch(() => undefined);
        const { createMatScene } = await import('./scene');
        if (cancelled) return;
        sceneRef.current = createMatScene(canvas, PORTRAIT, {
          onProgram: (blocks, on) => setProgram({ blocks, on }),
          onStats: setStats,
          onArrive: (id, stop) => setOpen({ id, stop }),
          onBusy: setBusy,
        });
        setReady(true);
      } catch {
        setFailed(true);
      }
    })();
    return () => {
      cancelled = true;
      sceneRef.current?.dispose();
      sceneRef.current = null;
    };
  }, []);

  useEffect(() => {
    sceneRef.current?.setPanelOpen(!!open);
  }, [open]);

  const drive = (id: MissionId) => sceneRef.current?.drive(id);
  const runTour = async () => {
    if (busy || touring.current) return;
    touring.current = true;
    for (const id of tour) {
      await sceneRef.current?.drive(id);
      await new Promise((r) => setTimeout(r, 1500));
    }
    touring.current = false;
  };
  const clock = `${Math.floor(stats.seconds / 60)}:${(stats.seconds % 60).toFixed(1).padStart(4, '0')}`;

  return (
    <div className={s.root}>
      <canvas ref={canvasRef} className={s.canvas} aria-label="3D competition table. Use the mission buttons to navigate." />
      {!ready && !failed && <div className={s.load}>Setting up the table…</div>}
      {failed && (
        <div className={s.load}>
          This browser could not start the 3D table. <a href={SUMMARY}>Read the quick view instead</a>.
        </div>
      )}

      <header className={s.top}>
        <div>
          <h1>{person.name}</h1>
          <p className={s.pitch}>{person.pitch} Tap a mission on the table, or its sign, and the robot drives you there.</p>
        </div>
        <div className={s.score} aria-live="polite">
          <div>
            <b>{stats.done.length}/9</b>
            <span>Missions</span>
          </div>
          <div>
            <b>{stats.cm} cm</b>
            <span>Driven</span>
          </div>
          <div>
            <b>{clock}</b>
            <span>Run time</span>
          </div>
        </div>
      </header>

      <div className={s.bottom}>
        <div className={s.prog} aria-hidden={program.blocks.length === 0}>
          <span className={`${s.blk} ${program.blocks.length ? s.blkDone : ''}`}>when started</span>
          {program.blocks.map((b, i) => (
            <span key={i + b} className={`${s.blk} ${i < program.on ? s.blkDone : i === program.on ? s.blkOn : ''}`}>
              {b}
            </span>
          ))}
        </div>
        <div className={s.btns}>
          <button type="button" onClick={() => sceneRef.current?.skip()} disabled={!busy}>
            Skip drive
          </button>
          <button type="button" className={s.go} onClick={runTour}>
            Run the whole match
          </button>
        </div>
        <nav className={s.chips} aria-label="Missions">
          {missions.map((m) => (
            <button
              key={m.id}
              type="button"
              className={`${s.chip} ${stats.done.includes(m.id) ? s.chipDone : ''}`}
              onClick={() => drive(m.id)}
            >
              {m.name}
            </button>
          ))}
          <a className={s.chip} href={SUMMARY}>
            Quick view
          </a>
        </nav>
      </div>

      <aside className={`${s.panel} ${open ? '' : s.hide}`} aria-live="polite">
        {open && (
          <>
            <button type="button" className={s.x} aria-label="Close" onClick={() => setOpen(null)}>
              ✕
            </button>
            <Panel id={open.id} stop={open.stop} done={stats.done.length} portrait={PORTRAIT} />
          </>
        )}
      </aside>
    </div>
  );
}
