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
  const [tab, setTab] = useState('Workspace');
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
    <a className="skip" href="#content">Skip to content</a>
    <header className="mast"><div className="bar"><a className="brand" href="/" aria-label="Folio home"><span className="mark" aria-hidden="true"><i/><i/><i/></span>Folio</a>
      <nav aria-label="Views">{['Workspace', 'History'].map(name => <button key={name} aria-current={tab === name ? 'page' : undefined} onClick={() => setTab(name)}>{name}</button>)}</nav>
      <div className="account"><a href="/docs">API docs <span aria-hidden="true">↗</span></a><button onClick={session ? logout : openAuth}>{session ? 'Sign out' : 'Sign in'}</button></div></div></header>
    <Workspace key={session?.user.id ?? 'guest'} tab={tab} session={session} client={client} openAuth={openAuth}/>
    <dialog ref={dialog} aria-labelledby="auth-title"><div className="dialog-head"><h2 id="auth-title">{register ? 'Create an account' : 'Sign in to Folio'}</h2><button className="close" aria-label="Close" onClick={() => dialog.current.close()}>×</button></div>
      <form onSubmit={authenticate}><label>Email<input name="email" type="email" autoComplete="email" required/></label>
      <label>Password<input name="password" type="password" autoComplete={register ? 'new-password' : 'current-password'} minLength={register ? 6 : 1} required/></label>
      {authError && <p role="alert">{authError}</p>}{message && <p role="status">{message}</p>}
      <button className="primary" disabled={busy}>{busy ? 'Please wait…' : register ? 'Create account' : 'Sign in'}</button></form>
      <button className="link" onClick={() => { setRegister(!register); setAuthError(''); setMessage(''); }}>{register ? 'Already registered? Sign in' : 'New to Folio? Create an account'}</button>
    </dialog>
  </>;
}

function Workspace({ tab, session, client, openAuth }) {
  const [passages, setPassages] = useState(blank);
  const [attempted, setAttempted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);
  const [trial, setTrial] = useState('loading');
  const counts = passages.map(p => words(p).length);
  const ready = counts.filter(validCount).length;
  const canAnalyze = !!session || trial === 'available';
  const action = busy ? 'Analyzing…' : session ? 'Analyze passages' : 'Run free analysis';
  const resultBox = useRef(null);
  useEffect(() => {
    if (session) return;
    const controller = new AbortController();
    fetch('/api/guest-trial', { signal: controller.signal }).then(async response => {
      if (!response.ok) throw new Error();
      setTrial((await response.json()).available ? 'available' : 'used');
    }).catch(() => { if (!controller.signal.aborted) setTrial('unavailable'); });
    return () => controller.abort();
  }, [session]);
  useEffect(() => { if (result) resultBox.current?.focus(); }, [result]);
  async function submit(event) {
    event.preventDefault(); setError('');
    if (!canAnalyze || busy || result) return;
    setAttempted(true);
    const issue = validate(passages);
    if (issue) { setError(issue); document.getElementById('passage-' + counts.findIndex(n => !validCount(n)))?.focus(); return; }
    setBusy(true);
    try {
      const data = await api(session ? client : null, { method: 'POST', body: JSON.stringify({ passages }) });
      setResult(data.analysis);
      if (!session) setTrial('used');
    } catch (e) {
      if (e.code === 'trial_used') setTrial('used');
      setError(e.message);
    }
    finally { setBusy(false); }
  }
  return <main id="content" className="shell">
    {tab === 'History' ? <History client={client} session={session} openAuth={openAuth}/> :
      <><PageTitle title="Text analyzer" description="Find the themes, tone, and takeaways that connect your ten passages."/>
      <form className="desk" onSubmit={submit}>
        <section className="paper sources"><div className="section-title"><h2>Source passages</h2><span>150–250 words each</span></div>
          {passages.map((p, i) => <div className="entry" key={i} id={'entry-' + i}><div className="entry-head"><label htmlFor={'passage-' + i}>Passage {String(i + 1).padStart(2,'0')}</label><span id={'count-' + i} className={validCount(counts[i]) ? 'good' : ''}>{validCount(counts[i]) && '✓ '}{counts[i]} words</span></div>
          <textarea id={'passage-' + i} aria-describedby={'count-' + i} disabled={busy || !canAnalyze} aria-invalid={(attempted || counts[i] > MAX_WORDS) && !validCount(counts[i])} maxLength={20000} placeholder="Write or paste your passage…" value={p} onChange={e => { setPassages(passages.map((old, n) => n === i ? e.target.value : old)); setError(''); setResult(null); }}/>
          {(attempted || counts[i] > MAX_WORDS) && !validCount(counts[i]) && <small>Enter 150–250 words for this passage.</small>}</div>)}
        {canAnalyze && !result && <button type="submit" className="end-action primary" disabled={busy}>{action}</button>}
        </section>
        <aside className="analysis"><h2>Analysis</h2><p>{session ? 'One combined reading, in up to 100 words.' : trial === 'available' ? 'Try one free analysis. Sign in for more and to save future results.' : trial === 'loading' ? 'Checking free analysis availability…' : trial === 'unavailable' ? 'Free analysis is temporarily unavailable. You can still sign in.' : 'Sign in to run more analyses and save future results.'}</p>
        <div className="progress-label"><strong>Passages ready</strong><span>{ready} / 10</span></div>
        <div className="meter" aria-hidden="true">{counts.map((c,i) => <i key={i} className={validCount(c) ? 'filled' : ''}/>)}</div>
        {error && <p role="alert">{error}</p>}
        {canAnalyze && !result && <button type="submit" className="primary" disabled={busy}>{action}</button>}
        {result && <section tabIndex={-1} ref={resultBox} className="result"><h3>Your analysis</h3><p>{result}</p>
          {session ? <button type="button" onClick={() => { setPassages(blank()); setResult(null); setAttempted(false); window.scrollTo(0,0); }}>New submission</button> : <p>Guest results are available on this page.</p>}</section>}
        {!session && (trial === 'used' || trial === 'unavailable') && <button type="button" className="primary" onClick={openAuth}>Sign in to analyze</button>}
        {canAnalyze && <details className="jump"><summary>Jump to passage</summary><div>{counts.map((c,i)=><a key={i} href={'#entry-'+i} aria-label={'Go to passage '+(i+1)} onClick={e=>{e.preventDefault();document.getElementById('passage-'+i)?.focus();}}>{i+1}</a>)}</div></details>}
        </aside></form></>}
    </main>;
}

function PageTitle({ title, description }) {
  return <div className="hero"><div><h1>{title}<span>.</span></h1><p>{description}</p></div>
    <div className="books" aria-hidden="true"><i/><i/><i/><i/><i/><i/><i/></div></div>;
}

async function api(client, options = {}, page = 0) {
  const session = client ? (await client.auth.getSession()).data.session : null;
  const response = await fetch('/api/submissions?page=' + page, { ...options, headers: {
    'Content-Type': 'application/json', ...(client && { Authorization: 'Bearer ' + (session?.access_token ?? '') })
  } });
  const body = await response.json();
  if (!response.ok) throw Object.assign(new Error(body.error || 'Request failed. Try again.'), { code: body.code });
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
  return <><PageTitle title="History" description="Revisit your saved analyses and the passages behind them."/>
    <section className="paper history"><h2>Saved analyses</h2>{!session ? <div className="empty"><p>Sign in to see your saved analyses.</p><button onClick={openAuth}>Sign in</button></div> :
    error ? <p role="alert">{error} <button onClick={() => setRetry(retry + 1)}>Retry</button></p> :
    !data ? <p role="status">Loading submissions…</p> : <>
      {!data.items.length && <div className="empty"><p>Your first saved analysis will appear here.</p></div>}
      {data.items.map(item => <article key={item.id}><time dateTime={item.created_at}>{new Date(item.created_at).toLocaleString()}</time>
        <p>{item.analysis}</p><details><summary>Read 10 source passages</summary>{item.passages.map(p => <section key={p.position}><h3>Passage {p.position}</h3><p>{p.body}</p></section>)}</details></article>)}
      {(page > 0 || data.hasMore) && <div className="pager"><button disabled={!page} onClick={() => setPage(page - 1)}>Previous</button><button disabled={!data.hasMore} onClick={() => setPage(page + 1)}>Next</button></div>}
    </>}</section></>;
}
