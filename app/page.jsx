'use client';
import { useEffect, useRef, useState } from 'react';
import { createClient } from '@supabase/supabase-js';
import { MAX_WORDS, MIN_WORDS, PASSAGES, validate, words } from '../lib/text.js';

const blank = () => Array(PASSAGES).fill('');
const validCount = count => count >= MIN_WORDS && count <= MAX_WORDS;

export default function Home() {
  const [client, setClient] = useState(null);
  const [session, setSession] = useState(null);
  const [authError, setAuthError] = useState('');
  const [message, setMessage] = useState('');
  const [register, setRegister] = useState(false);
  const [busy, setBusy] = useState(false);
  const dialog = useRef(null);
  useEffect(() => {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
    if (!url || !key) return;
    const db = createClient(url, key);
    setClient(db);
    const { data } = db.auth.onAuthStateChange((event, value) => {
      setSession(value);
      if (value) dialog.current?.close();
    });
    return () => data.subscription.unsubscribe();
  }, []);
  function openAuth() {
    setAuthError(''); setMessage(''); dialog.current.showModal();
  }
  async function authenticate(event) {
    event.preventDefault();
    setAuthError(''); setMessage('');
    if (!client) { setAuthError('Login will be available once Supabase is configured.'); return; }
    const { email, password } = Object.fromEntries(new FormData(event.currentTarget));
    setBusy(true);
    try {
      const result = register ? await client.auth.signUp({ email, password }) : await client.auth.signInWithPassword({ email, password });
      if (result.error) throw result.error;
      if (!result.data.session) setMessage('Check your email to confirm your account, then sign in.');
    } catch (error) { setAuthError(error.message); }
    finally { setBusy(false); }
  }
  async function logout() {
    const { error } = await client.auth.signOut({ scope: 'local' });
    if (error) { openAuth(); setAuthError(error.message); }
  }
  return <>
    <header><div className="bar"><a className="brand" href="/"><span className="mark" aria-hidden="true">≋</span>Folio</a>
      <div className="account"><a href="/docs">API docs ↗</a><button onClick={session ? logout : openAuth}>{session ? 'Sign out' : 'Sign in'}</button></div></div></header>
    <Workspace key={session?.user.id ?? 'guest'} session={session} client={client} openAuth={openAuth}/>
    <dialog ref={dialog} aria-labelledby="auth-title"><button className="close" aria-label="Close" onClick={() => dialog.current.close()}>×</button>
      <h2 id="auth-title">{register ? 'Create an account' : 'Sign in to Folio'}</h2>
      <form onSubmit={authenticate}><label>Email<input name="email" type="email" autoComplete="email" required/></label>
      <label>Password<input name="password" type="password" autoComplete={register ? 'new-password' : 'current-password'} minLength={register ? 6 : 1} required/></label>
      {authError && <p role="alert">{authError}</p>}{message && <p role="status">{message}</p>}
      <button className="primary" disabled={busy}>{busy ? 'Please wait…' : register ? 'Create account' : 'Sign in'}</button></form>
      <button className="link" onClick={() => { setRegister(!register); setAuthError(''); setMessage(''); }}>{register ? 'Already registered? Sign in' : 'New to Folio? Create an account'}</button>
    </dialog>
  </>;
}

function Workspace({ session, client, openAuth }) {
  const [tab, setTab] = useState('Workspace');
  const [passages, setPassages] = useState(blank);
  const [attempted, setAttempted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);
  const counts = passages.map(p => words(p).length);
  const ready = counts.filter(validCount).length;
  const resultBox = useRef(null);
  useEffect(() => { if (result) resultBox.current?.focus(); }, [result]);
  async function submit(event) {
    event.preventDefault(); setAttempted(true); setError('');
    if (!session) { openAuth(); return; }
    const issue = validate(passages);
    if (issue) { setError(issue); document.getElementById('passage-' + counts.findIndex(n => !validCount(n)))?.focus(); return; }
    setBusy(true);
    try {
      const data = await api(client, { method: 'POST', body: JSON.stringify({ passages }) });
      setResult(data.analysis);
    } catch (e) { setError(e.message); }
    finally { setBusy(false); }
  }
  return <main><nav aria-label="Views">{['Workspace', 'History'].map(name => <button key={name} aria-current={tab === name ? 'page' : undefined} onClick={() => setTab(name)}>{name}</button>)}</nav>
    {tab === 'History' ? <History client={client} session={session} openAuth={openAuth}/> :
      <><h1>Text analyzer<span>.</span></h1><p className="intro">Read ten passages together. Find the themes, tone, and takeaways they share.</p>
      <form className="desk" onSubmit={submit}>
        <section className="paper"><div className="section-title"><h2>Source passages</h2><span>150–250 words each</span></div>
          {passages.map((p, i) => <div className="entry" key={i}><div className="entry-head"><label htmlFor={'passage-' + i}>Passage {String(i + 1).padStart(2, '0')}</label><span id={'count-' + i} className={validCount(counts[i]) ? 'good' : ''}>{counts[i]} words</span></div>
          <textarea id={'passage-' + i} aria-describedby={'count-' + i} disabled={busy || !session} aria-invalid={(attempted || counts[i] > MAX_WORDS) && !validCount(counts[i])} maxLength={20000} placeholder="Write or paste your passage…" value={p} onChange={e => { setPassages(passages.map((old, n) => n === i ? e.target.value : old)); setError(''); setResult(null); }}/>
          {(attempted || counts[i] > MAX_WORDS) && !validCount(counts[i]) && <small>Enter 150–250 words for this passage.</small>}</div>)}
        </section>
        <aside><h2>Analysis</h2><p>One combined reading of all ten passages, in up to 100 words.</p>
        <div className="meter" aria-hidden="true">{counts.map((c,i) => <i key={i} className={validCount(c) ? 'filled' : ''}/>)}</div><strong>{ready} of 10 passages ready</strong>
        {error && <p role="alert">{error}</p>}
        <button type="submit" className="primary" disabled={busy || !!result}>{busy ? 'Analyzing…' : result ? 'Analysis saved' : !session ? 'Sign in to analyze' : 'Analyze passages →'}</button>
        {result && <section tabIndex={-1} ref={resultBox} className="result"><h3>Your analysis</h3><p>{result}</p><button type="button" onClick={() => { setPassages(blank()); setResult(null); setAttempted(false); window.scrollTo(0,0); }}>New submission</button></section>}
        </aside></form></>}
    </main>;
}

async function api(client, options = {}, page = 0) {
  const { data } = await client.auth.getSession();
  const response = await fetch('/api/submissions?page=' + page, { ...options, headers: {
    'Content-Type': 'application/json', Authorization: 'Bearer ' + (data.session?.access_token ?? '')
  } });
  const body = await response.json();
  if (!response.ok) throw new Error(body.error || 'Request failed. Try again.');
  return body;
}

function History({ client, session, openAuth }) {
  const [page, setPage] = useState(0);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    if (!session) return;
    let active = true;
    setData(null); setError('');
    api(client, {}, page).then(value => { if (active) setData(value); })
      .catch(e => { if (active) setError(e.message); });
    return () => { active = false; };
  }, [client, session, page, retry]);
  return <><h1>History<span>.</span></h1><p className="intro">Revisit your analyses and the passages behind them.</p>
    <section className="paper history">{!session ? <p><button onClick={openAuth}>Sign in</button> to view your history.</p> :
    error ? <p role="alert">{error} <button onClick={() => setRetry(retry + 1)}>Retry</button></p> :
    !data ? <p role="status">Loading submissions…</p> : <>
      {!data.items.length && <p>Your first saved analysis will appear here.</p>}
      {data.items.map(item => <article key={item.id}><time dateTime={item.created_at}>{new Date(item.created_at).toLocaleString()}</time>
        <p>{item.analysis}</p><details><summary>Read 10 source passages</summary>{item.passages.map(p => <section key={p.position}><h3>Passage {p.position}</h3><p>{p.body}</p></section>)}</details></article>)}
      {(page > 0 || data.hasMore) && <div className="pager"><button disabled={!page} onClick={() => setPage(page - 1)}>Previous</button><button disabled={!data.hasMore} onClick={() => setPage(page + 1)}>Next</button></div>}
    </>}</section></>;
}
