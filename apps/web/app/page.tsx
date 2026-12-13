"use client";

import { type FormEvent, useCallback, useEffect, useMemo, useState } from "react";

type User = { id: number; email: string; full_name: string };
type Resume = {
  id: number; title: string; original_filename: string; file_size: number;
  is_default: boolean; parsed_data: Record<string, unknown> | null; created_at: string;
};
type Job = {
  id: number; title: string; company_name: string; description: string;
  location?: string | null; required_skills?: string[] | null; preferred_skills?: string[] | null;
};
type Match = {
  overall_score: number;
  ats_breakdown: Record<string, number>;
  skill_gap: { matched_skills: string[]; preferred_skill_matches: string[]; missing_skills: string[] };
  strengths: string[]; weaknesses: string[]; suggestions: string[];
};

const API_URL = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000").replace(/\/$/, "");

async function request<T>(path: string, token?: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (token) headers.set("Authorization", `Bearer ${token}`);
  if (init.body && !(init.body instanceof FormData) && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  const response = await fetch(`${API_URL}${path}`, { ...init, headers });
  if (!response.ok) {
    const payload = await response.json().catch(() => null);
    const detail = payload?.detail;
    throw new Error(typeof detail === "string" ? detail : `Request failed (${response.status})`);
  }
  if (response.status === 204) return undefined as T;
  return response.json() as Promise<T>;
}

function initials(name: string) {
  return name.split(" ").filter(Boolean).slice(0, 2).map((part) => part[0]).join("").toUpperCase();
}

export default function Home() {
  const [token, setToken] = useState("");
  const [user, setUser] = useState<User | null>(null);
  const [resumes, setResumes] = useState<Resume[]>([]);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [match, setMatch] = useState<Match | null>(null);
  const [selectedResume, setSelectedResume] = useState("");
  const [selectedJob, setSelectedJob] = useState("");
  const [mode, setMode] = useState<"login" | "register">("register");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [resumeTitle, setResumeTitle] = useState("My resume");
  const [resumeFile, setResumeFile] = useState<File | null>(null);
  const [jobTitle, setJobTitle] = useState("");
  const [company, setCompany] = useState("");
  const [jobDescription, setJobDescription] = useState("");
  const [skills, setSkills] = useState("");

  const refresh = useCallback(async (authToken: string) => {
    const [me, resumeData, jobData] = await Promise.all([
      request<User>("/api/v1/auth/me", authToken),
      request<{ resumes: Resume[] }>("/api/v1/resumes", authToken),
      request<{ jobs: Job[] }>("/api/v1/jobs", authToken),
    ]);
    setUser(me);
    setResumes(resumeData.resumes);
    setJobs(jobData.jobs);
    setSelectedResume((current) => current || String(resumeData.resumes[0]?.id ?? ""));
    setSelectedJob((current) => current || String(jobData.jobs[0]?.id ?? ""));
  }, []);

  useEffect(() => {
    const saved = window.localStorage.getItem("jobgenie_token");
    if (saved) {
      void Promise.resolve().then(() => refresh(saved)).then(() => setToken(saved)).catch(() => {
        window.localStorage.removeItem("jobgenie_token");
      });
    }
  }, [refresh]);

  const selectedResumeData = useMemo(
    () => resumes.find((item) => String(item.id) === selectedResume),
    [resumes, selectedResume],
  );

  async function handleAuth(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true); setError(""); setNotice("");
    const form = new FormData(event.currentTarget);
    const email = String(form.get("email") || "");
    const password = String(form.get("password") || "");
    try {
      if (mode === "register") {
        await request<User>("/api/v1/auth/register", undefined, {
          method: "POST",
          body: JSON.stringify({ full_name: form.get("full_name"), email, password }),
        });
      }
      const result = await request<{ access_token: string }>("/api/v1/auth/login", undefined, {
        method: "POST", body: JSON.stringify({ email, password }),
      });
      window.localStorage.setItem("jobgenie_token", result.access_token);
      setToken(result.access_token);
      await refresh(result.access_token);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to authenticate.");
    } finally { setBusy(false); }
  }

  function logout() {
    window.localStorage.removeItem("jobgenie_token");
    setToken(""); setUser(null); setResumes([]); setJobs([]); setMatch(null);
    setSelectedResume(""); setSelectedJob("");
  }

  async function uploadResume(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    if (!resumeFile || !token) return;
    setBusy(true); setError(""); setNotice("");
    const data = new FormData();
    data.append("title", resumeTitle);
    data.append("file", resumeFile);
    try {
      await request<Resume>("/api/v1/resumes/upload", token, { method: "POST", body: data });
      await refresh(token);
      setResumeFile(null);
      setNotice("Resume uploaded. If parsing is configured, extracted details are ready to use.");
      formElement.reset();
    } catch (err) { setError(err instanceof Error ? err.message : "Resume upload failed."); }
    finally { setBusy(false); }
  }

  async function addJob(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true); setError(""); setNotice("");
    try {
      const created = await request<Job>("/api/v1/jobs", token, {
        method: "POST",
        body: JSON.stringify({
          title: jobTitle, company_name: company, description: jobDescription,
          required_skills: skills.split(",").map((item) => item.trim()).filter(Boolean),
        }),
      });
      await refresh(token);
      setSelectedJob(String(created.id));
      setJobTitle(""); setCompany(""); setJobDescription(""); setSkills("");
      setNotice("Job added to your tracker.");
    } catch (err) { setError(err instanceof Error ? err.message : "Unable to save job."); }
    finally { setBusy(false); }
  }

  async function runMatch() {
    if (!selectedResume || !selectedJob) return;
    setBusy(true); setError(""); setNotice(""); setMatch(null);
    try {
      const result = await request<Match>(
        `/api/v1/matching/jobs/${selectedJob}/resumes/${selectedResume}`, token,
      );
      setMatch(result);
    } catch (err) { setError(err instanceof Error ? err.message : "Matching failed."); }
    finally { setBusy(false); }
  }

  async function setDefaultResume(id: number) {
    setBusy(true); setError("");
    try { await request(`/api/v1/resumes/${id}/default`, token, { method: "PATCH" }); await refresh(token); }
    catch (err) { setError(err instanceof Error ? err.message : "Could not set default resume."); }
    finally { setBusy(false); }
  }

  if (!user) {
    return (
      <main className="auth-shell">
        <div className="auth-visual">
          <a className="brand brand-light" href="#"><span className="brand-mark">J</span> jobgenie<span className="brand-dot">.</span></a>
          <div className="auth-copy">
            <span className="eyebrow eyebrow-light">YOUR CAREER, WITH CLARITY</span>
            <h1>Make your next move<br /><em>your best one.</em></h1>
            <p>One workspace to understand your strengths, tailor your applications, and move forward with confidence.</p>
            <div className="auth-proof"><span className="proof-icon">✳</span><span>Resume intelligence</span><i /><span>Job matching</span><i /><span>Career focus</span></div>
          </div>
          <div className="auth-orbit orbit-one" /><div className="auth-orbit orbit-two" />
          <div className="auth-foot">A calmer, smarter way to navigate your job search.</div>
        </div>
        <section className="auth-panel">
          <div className="auth-mobile-brand"><a className="brand" href="#"><span className="brand-mark">J</span> jobgenie<span className="brand-dot">.</span></a></div>
          <div className="auth-card">
            <span className="eyebrow">GET STARTED</span>
            <h2>{mode === "register" ? "Create your workspace" : "Welcome back"}</h2>
            <p className="muted">{mode === "register" ? "Build a more intentional job search, one step at a time." : "Sign in to pick up where you left off."}</p>
            {error && <div className="alert alert-error">{error}</div>}
            <form onSubmit={handleAuth} className="form-stack">
              {mode === "register" && <label>Full name<input name="full_name" placeholder="Your name" autoComplete="name" required minLength={2} /></label>}
              <label>Email address<input name="email" type="email" placeholder="you@example.com" autoComplete="email" required /></label>
              <label>Password<input name="password" type="password" placeholder="At least 8 characters" autoComplete={mode === "register" ? "new-password" : "current-password"} required minLength={8} /></label>
              <button className="button button-primary button-full" disabled={busy}>{busy ? "Please wait…" : mode === "register" ? "Create account" : "Sign in"} <span>↗</span></button>
            </form>
            <p className="auth-switch">{mode === "register" ? "Already have an account?" : "New to JobGenie?"} <button onClick={() => { setMode(mode === "register" ? "login" : "register"); setError(""); }}>{mode === "register" ? "Sign in" : "Create an account"}</button></p>
            <p className="legal-note">By continuing, you agree to use JobGenie responsibly. Your resume data is private to your account.</p>
          </div>
          <div className="auth-panel-foot">© {new Date().getFullYear()} JobGenie AI</div>
        </section>
      </main>
    );
  }

  return (
    <main className="app-shell">
      <aside className="sidebar">
        <a className="brand" href="#"><span className="brand-mark">J</span> jobgenie<span className="brand-dot">.</span></a>
        <div className="side-label">WORKSPACE</div>
        <a className="side-link active" href="#overview"><span>◫</span> Overview</a>
        <a className="side-link" href="#resumes"><span>▤</span> My resumes <b>{resumes.length}</b></a>
        <a className="side-link" href="#jobs"><span>⌑</span> Job tracker <b>{jobs.length}</b></a>
        <a className="side-link" href="#matcher"><span>✳</span> Resume matcher</a>
        <div className="sidebar-bottom">
          <div className="side-tip"><span className="tip-spark">✦</span><strong>Small steps add up.</strong><p>Keep your profile current and tailor each application to the role.</p></div>
          <div className="user-chip"><span className="avatar">{initials(user.full_name)}</span><span className="user-meta"><strong>{user.full_name}</strong><small>{user.email}</small></span><button className="icon-button" onClick={logout} aria-label="Sign out" title="Sign out">↪</button></div>
        </div>
      </aside>

      <section className="main-area">
        <header className="topbar"><div><span className="breadcrumb">Workspace</span><span className="breadcrumb-sep">/</span><strong>Overview</strong></div><div className="topbar-right"><span className="status-pill"><i /> API connected</span><span className="avatar avatar-small">{initials(user.full_name)}</span></div></header>
        <div className="content">
          <div className="welcome-row" id="overview"><div><span className="eyebrow">YOUR CAREER WORKSPACE</span><h1>Good to have you here, {user.full_name.split(" ")[0]}<span className="wave">✳</span></h1><p className="muted">A little progress today can make a big difference tomorrow.</p></div><div className="date-chip">{new Date().toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })}</div></div>
          {error && <div className="alert alert-error">{error}<button onClick={() => setError("")}>×</button></div>}
          {notice && <div className="alert alert-success">{notice}<button onClick={() => setNotice("")}>×</button></div>}
          <div className="stat-grid">
            <div className="stat-card"><span className="stat-icon lavender">▤</span><span className="stat-label">RESUMES SAVED</span><strong>{resumes.length.toString().padStart(2, "0")}</strong><small>Your career snapshots</small></div>
            <div className="stat-card"><span className="stat-icon peach">⌑</span><span className="stat-label">JOBS TRACKED</span><strong>{jobs.length.toString().padStart(2, "0")}</strong><small>Opportunities in focus</small></div>
            <div className="stat-card"><span className="stat-icon mint">✳</span><span className="stat-label">LATEST MATCH</span><strong>{match ? "Done" : "—"}</strong><small>{match ? "Analysis completed" : "Ready when you are"}</small></div>
          </div>

          <div className="section-heading"><div><span className="eyebrow">GET THINGS MOVING</span><h2>Your workspace</h2></div><span className="section-note">Your information stays private to your account.</span></div>
          <div className="workspace-grid">
            <section className="panel" id="resumes"><div className="panel-heading"><div><span className="panel-icon lavender">▤</span><div><h3>Resume library</h3><p>Keep your best experience ready.</p></div></div><span className="count-badge">{resumes.length} saved</span></div>
              <form className="compact-form" onSubmit={uploadResume}><label>Resume name<input value={resumeTitle} onChange={(e) => setResumeTitle(e.target.value)} placeholder="e.g. Data Scientist Resume" required /></label><label className="file-drop"><input type="file" accept=".pdf,.docx" onChange={(e) => setResumeFile(e.target.files?.[0] || null)} /><span className="file-symbol">↑</span><span><strong>{resumeFile?.name || "Choose a PDF or DOCX file"}</strong><small>Maximum file size: 5 MB</small></span></label><button className="button button-dark button-full" disabled={busy || !resumeFile}>{busy ? "Working…" : "Upload resume"} <span>↗</span></button></form>
              <div className="list-divider" />
              {resumes.length === 0 ? <div className="empty-state"><span>▤</span><strong>Your resume library is empty</strong><p>Upload a resume to start building your career profile.</p></div> : <div className="item-list">{resumes.map((resume) => <div className="resume-item" key={resume.id}><span className="file-badge">{resume.original_filename.split(".").pop()?.toUpperCase() || "FILE"}</span><span className="item-copy"><strong>{resume.title}</strong><small>{resume.original_filename} · {(resume.file_size / 1024).toFixed(0)} KB</small></span>{resume.is_default ? <span className="default-tag">Default</span> : <button className="text-button" onClick={() => setDefaultResume(resume.id)}>Set default</button>}</div>)}</div>}
            </section>

            <section className="panel" id="jobs"><div className="panel-heading"><div><span className="panel-icon peach">⌑</span><div><h3>Job tracker</h3><p>Save roles worth exploring.</p></div></div><span className="count-badge">{jobs.length} tracked</span></div>
              <form className="compact-form" onSubmit={addJob}><div className="field-row"><label>Job title<input value={jobTitle} onChange={(e) => setJobTitle(e.target.value)} placeholder="Data Scientist Intern" required /></label><label>Company<input value={company} onChange={(e) => setCompany(e.target.value)} placeholder="Company name" required /></label></div><label>Job description<textarea value={jobDescription} onChange={(e) => setJobDescription(e.target.value)} placeholder="Paste the role description…" rows={3} required /></label><label>Required skills <span className="optional">(comma separated)</span><input value={skills} onChange={(e) => setSkills(e.target.value)} placeholder="Python, SQL, Machine Learning" /></label><button className="button button-dark button-full" disabled={busy || !jobTitle.trim() || !company.trim() || !jobDescription.trim()}>Save opportunity <span>↗</span></button></form>
              <div className="list-divider" />
              {jobs.length === 0 ? <div className="empty-state"><span>⌑</span><strong>No opportunities yet</strong><p>Add a role to compare it with your resume.</p></div> : <div className="item-list">{jobs.slice(0, 4).map((job) => <div className="job-item" key={job.id}><span className="company-avatar">{job.company_name.slice(0, 1).toUpperCase()}</span><span className="item-copy"><strong>{job.title}</strong><small>{job.company_name}{job.location ? ` · ${job.location}` : ""}</small></span><button className="text-button" onClick={() => { setSelectedJob(String(job.id)); document.getElementById("matcher")?.scrollIntoView({ behavior: "smooth" }); }}>Match ↗</button></div>)}</div>}
            </section>
          </div>

          <section className="matcher-panel" id="matcher"><div className="matcher-intro"><span className="matcher-icon">✳</span><div><span className="eyebrow eyebrow-light">A MORE INTENTIONAL APPLICATION</span><h2>Find your fit.</h2><p>Compare a resume with a job description to see where you align and where to focus next.</p></div></div><div className="matcher-controls"><label>Choose a resume<select value={selectedResume} onChange={(e) => { setSelectedResume(e.target.value); setMatch(null); }}><option value="">Select resume</option>{resumes.map((r) => <option value={r.id} key={r.id}>{r.title}</option>)}</select></label><label>Choose a job<select value={selectedJob} onChange={(e) => { setSelectedJob(e.target.value); setMatch(null); }}><option value="">Select job</option>{jobs.map((j) => <option value={j.id} key={j.id}>{j.title} · {j.company_name}</option>)}</select></label><button className="button button-accent" onClick={runMatch} disabled={busy || !selectedResume || !selectedJob}>{busy ? "Analysing…" : "Analyse match"} <span>↗</span></button></div>
            {selectedResumeData && !selectedResumeData.parsed_data && <p className="matcher-hint">This resume has not been parsed yet. Configure the resume AI provider on the API to enable skill extraction and meaningful matching.</p>}
            {match && <div className="match-results"><div className="score-card"><span className="score-number">{match.overall_score}<small>/100</small></span><strong>Overall alignment</strong><span className="score-caption">A guide to help you tailor your application — not a hiring prediction.</span></div><div className="breakdown"><h3>Score breakdown</h3>{Object.entries(match.ats_breakdown).map(([key, value]) => <div className="metric-row" key={key}><span>{key.replaceAll("_", " ")}</span><div className="metric-track"><i style={{ width: `${value}%` }} /></div><b>{value}%</b></div>)}</div><div className="insight-column"><div><h3>What aligns</h3>{match.strengths.length ? match.strengths.map((x) => <p className="insight good" key={x}>✓ {x}</p>) : <p className="muted">No strong matches identified yet.</p>}</div><div><h3>Skills to highlight</h3><div className="skill-tags">{match.skill_gap.matched_skills.map((x) => <span className="skill-tag" key={x}>{x}</span>)}</div></div><div><h3>Potential gaps</h3><div className="skill-tags">{match.skill_gap.missing_skills.length ? match.skill_gap.missing_skills.map((x) => <span className="skill-tag missing" key={x}>{x}</span>) : <span className="muted">No required-skill gaps detected.</span>}</div></div><div><h3>Next steps</h3>{match.suggestions.map((x) => <p className="insight" key={x}>↗ {x}</p>)}</div></div></div>}
          </section>
          <footer className="app-footer"><span>JobGenie AI <span className="brand-dot">.</span></span><span>Build a career story you are proud of.</span><a href="https://github.com/dhanush-1704/jobgenie-ai" target="_blank" rel="noreferrer">Open source project ↗</a></footer>
        </div>
      </section>
    </main>
  );
}
