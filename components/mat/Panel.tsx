// The reading panel for each mission. Every word comes from content/site.ts and content/testimonials.ts.
import { person, who, route, authoring, builds, briefs, lab, scale, contact } from '@/content/site';
import { testimonials, featured } from '@/content/testimonials';
import type { MissionId } from '@/content/mat';
import s from './mat.module.css';

type Props = { id: MissionId; stop?: number; done: number; portrait: string };

export default function Panel({ id, stop, done, portrait }: Props) {
  switch (id) {
    case 'who':
      return (
        <>
          <p className={s.k}>Mission: Launch</p>
          <h2>{who.title}</h2>
          <div className={s.who}>
            <img src={portrait} alt={person.name} />
            <p>{person.now}</p>
          </div>
          <p>{who.body}</p>
          <dl className={s.facts}>
            {who.facts.slice(1).map((f) => (
              <div key={f.k}>
                <dt>{f.k}</dt>
                <dd>{f.v}</dd>
              </div>
            ))}
          </dl>
        </>
      );
    case 'route': {
      const n = stop ?? route.length - 1;
      return (
        <>
          <p className={s.k}>Mission: Route</p>
          <h2>From a training room in Coimbatore to the labs in Dubai</h2>
          {route.slice(0, n + 1).map((r, i) => (
            <div key={r.id} className={`${s.item} ${i === n ? s.cur : ''}`}>
              <h3>{r.org}</h3>
              <div className={s.m}>
                {r.role} · {r.city ?? r.country} · {r.period}
              </div>
              <p>{r.body}</p>
              {r.wins && (
                <ul>
                  {r.wins.map((w) => (
                    <li key={w}>{w}</li>
                  ))}
                </ul>
              )}
            </div>
          ))}
        </>
      );
    }
    case 'books':
      return (
        <>
          <p className={s.k}>Mission: Books</p>
          <h2>{authoring.title}</h2>
          <p>{authoring.body}</p>
          {authoring.books.map((b) => (
            <div key={b.n} className={s.item}>
              <h3>{b.title}</h3>
              <p>{b.body}</p>
            </div>
          ))}
        </>
      );
    case 'builds':
      return (
        <>
          <p className={s.k}>Mission: Builds</p>
          <h2>{builds.title}</h2>
          <p>{builds.body}</p>
          {builds.items.map((b) => (
            <div key={b.id} className={s.item}>
              <h3>{b.name}</h3>
              {b.tagline && <div className={s.m}>{b.tagline}</div>}
              <p>{b.body}</p>
              {(b.live || b.code) && (
                <p>
                  {b.live && (
                    <a href={b.live} target="_blank" rel="noopener noreferrer">
                      {b.liveLabel ?? 'Open the live build'}
                    </a>
                  )}
                  {b.live && b.code && ' · '}
                  {b.code && (
                    <a href={b.code} target="_blank" rel="noopener noreferrer">
                      Code
                    </a>
                  )}
                </p>
              )}
            </div>
          ))}
        </>
      );
    case 'briefs':
      return (
        <>
          <p className={s.k}>Mission: Briefs</p>
          <h2>{briefs.body}</h2>
          {briefs.items.map((b) => (
            <div key={b.n} className={s.item}>
              <h3>{b.title}</h3>
              <p>{b.body}</p>
            </div>
          ))}
        </>
      );
    case 'stack':
      return (
        <>
          <p className={s.k}>Mission: Stack</p>
          <h2>{lab.body}</h2>
          {lab.groups.map((g) => (
            <div key={g.id} className={s.item}>
              <h3>{g.title}</h3>
              <p>{g.items.join(', ')}</p>
            </div>
          ))}
        </>
      );
    case 'scale':
      return (
        <>
          <p className={s.k}>Mission: Scale</p>
          <h2>{scale.title}</h2>
          {scale.stats.map((st) => (
            <div key={st.label} className={s.stat}>
              <b>
                {st.value >= 1000 ? st.value.toLocaleString('en') : st.value}
                {st.suffix ?? ''}
              </b>
              <span>{st.label}</span>
            </div>
          ))}
          <div className={s.item}>
            <h3>{scale.fll.title}</h3>
            <p>{scale.fll.body}</p>
          </div>
        </>
      );
    case 'words': {
      const list = featured.map((n) => testimonials.find((t) => t.name === n)).filter(Boolean);
      return (
        <>
          <p className={s.k}>Mission: Words</p>
          <h2>What colleagues say</h2>
          {list.map((t) => (
            <blockquote key={t!.name}>
              {t!.quote}
              <footer>
                {t!.name}, {t!.role}
              </footer>
            </blockquote>
          ))}
        </>
      );
    }
    case 'contact':
      return (
        <>
          <p className={s.k}>Mission: Finish</p>
          <h2>{contact.title}</h2>
          <p>{contact.body}</p>
          <p>
            <a href={person.linkedin} target="_blank" rel="noopener noreferrer">
              {person.linkedinShort}
            </a>
            <br />
            {person.location}
          </p>
          <p className={s.m}>
            {done >= 9 ? 'All nine missions complete. Match over, thanks for playing.' : `${9 - done} missions still on the table.`}
          </p>
        </>
      );
  }
}
