'use client'

import { useCallback, useEffect, useState } from 'react'
import Link from 'next/link'
import { Button } from '@/components/ui/button'
import PageHeader from '../components/PageHeader'
import { PlanningCalendar } from './planning-calendar'
import { Records } from './records'
import { Interests } from './interests'
import { ProgrammeRegister } from './programme-register'
import { Reports } from './reports'
import { selectPriorities } from '@/lib/programme-manager/priorities'

type Task = { id: string; title: string; programme: string; owner: string; due_date: string | null; priority: 'P0' | 'P1' | 'P2'; status: 'not_started' | 'in_progress' | 'blocked' | 'done'; blocker: string }
type Draft = Omit<Task, 'id'>
const empty: Draft = { title: '', programme: '', owner: '', due_date: null, priority: 'P1', status: 'not_started', blocker: '' }
const labels: Record<Task['status'], string> = { not_started: 'Not started', in_progress: 'In progress', blocked: 'Blocked', done: 'Done' }
const field = 'mt-1 w-full rounded-md border border-neutral-300 bg-white px-3 py-2 text-sm text-neutral-900'

const sections = {
  overview: 'Overview', tasks: 'Tasks', calendar: '2027 Calendar', programmes: 'Programmes',
  partners: 'Partnerships', impact: 'Impact', interests: 'Member interest', reports: 'Weekly summaries',
} as const
type Section = keyof typeof sections
type TaskFilter = 'all' | 'overdue' | 'blocked' | 'undated'
const taskFilters: Record<TaskFilter, string> = {
  all: 'All tasks', overdue: 'Overdue', blocked: 'Blocked', undated: 'Without a due date',
}

export default function ProgrammesPage() {
  const [tasks, setTasks] = useState<Task[]>([])
  const [loading, setLoading] = useState(true)
  const [hasLoaded, setHasLoaded] = useState(false)
  const [error, setError] = useState('')
  const [draft, setDraft] = useState<Draft>(empty)
  const [editing, setEditing] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [tab, setTab] = useState<Section>('overview')
  const [filter, setFilter] = useState<TaskFilter>('all')
  const [formOpen, setFormOpen] = useState(false)
  const load = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/programme-manager', { cache: 'no-store' })
      const body = await res.json()
      if (!res.ok) throw new Error(body.message || 'Could not load tasks.')
      setTasks(body.tasks); setHasLoaded(true); setError('')
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not load tasks.') }
    finally { setLoading(false) }
  }, [])
  useEffect(() => { void load() }, [load])
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Lagos', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
  const priorities = selectPriorities(tasks, today)
  const taskGroups = {
    all: tasks,
    overdue: tasks.filter(task => task.status !== 'done' && task.due_date && task.due_date < today),
    blocked: tasks.filter(task => task.status === 'blocked'),
    undated: tasks.filter(task => task.status !== 'done' && !task.due_date),
  }
  function showTasks(nextFilter: TaskFilter) {
    setFilter(nextFilter)
    setTab('tasks')
  }
  const save = async (event: React.FormEvent) => {
    event.preventDefault(); setSaving(true); setError('')
    try {
      const res = await fetch('/api/admin/programme-manager', { method: editing ? 'PATCH' : 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(editing ? { ...draft, id: editing } : draft) })
      const body = await res.json()
      if (!res.ok) throw new Error(body.message || 'Could not save task.')
      setTasks((old) => editing ? old.map((task) => task.id === editing ? body.task : task) : [...old, body.task])
      setDraft(empty); setEditing(null); setFormOpen(false)
    } catch (e) { setError(e instanceof Error ? e.message : 'Could not save task.') }
    finally { setSaving(false) }
  }
  const edit = (task: Task) => { const { id, ...values } = task; setDraft(values); setEditing(id); setFormOpen(true); setTab('tasks'); window.scrollTo({ top: 0, behavior: 'smooth' }) }
  const taskList = (items: Task[]) => items.length ? <ul className="divide-y divide-neutral-200">{items.map((task) => <li key={task.id} className="flex flex-wrap items-start justify-between gap-3 py-4"><div className="min-w-0"><p className="font-medium text-neutral-950">{task.title}</p><p className="mt-1 text-sm text-neutral-600">{task.programme} · {task.owner || 'Owner not assigned'} · {task.due_date || 'No due date'} · {labels[task.status]} · {task.priority}</p>{task.blocker && <p className="mt-1 text-sm text-red-700">Blocker: {task.blocker}</p>}</div><button type="button" onClick={() => edit(task)} className="min-h-11 rounded-md border border-neutral-300 px-3 text-sm">Edit task</button></li>)}</ul> : <p className="py-4 text-sm text-neutral-600">No tasks to show.</p>
  return <div className="programme-workspace mx-auto w-full min-w-0 max-w-6xl space-y-4">
    <PageHeader title="Programmes & Impact" />
    <nav aria-label="Programme manager" className="programme-sections">
      <label className="programme-section-picker">Section
        <select value={tab} onChange={event => setTab(event.target.value as Section)}>
          {Object.entries(sections).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select>
      </label>
      <div className="programme-section-tabs">
        {Object.entries(sections).map(([key, label]) => <button key={key} type="button"
          onClick={() => setTab(key as Section)} aria-pressed={tab === key}>{label}</button>)}
      </div>
    </nav>
    {(tab === 'overview' || tab === 'tasks') && <>
    {error && <div role="alert" className="rounded-md border border-red-300 bg-red-50 p-4 text-sm text-red-900">{error} <button type="button" onClick={() => { setLoading(true); void load() }} className="underline">Retry loading</button></div>}
    {loading ? <p>Loading programme tasks…</p> : !hasLoaded ? <p className="text-sm text-neutral-600">Programme tasks are unavailable. Retry to continue.</p> : <>
      {tab === 'overview' && <div className="space-y-4">
        <section aria-labelledby="task-attention-heading">
          <h2 id="task-attention-heading" className="mb-2 text-lg font-semibold">Tasks needing attention</h2>
          <div className="grid grid-cols-3 gap-2">
            {(['overdue', 'blocked', 'undated'] as const).map(key => <button key={key} type="button"
              data-admin-stat className="programme-metric min-w-0 text-left" onClick={() => showTasks(key)}>
              <strong className="block text-2xl font-semibold tabular-nums">{taskGroups[key].length}</strong>
              <span className="text-sm">{taskFilters[key]}</span>
            </button>)}
          </div>
        </section>
        <section className="admin-panel p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg font-semibold">This week’s priorities</h2>
            <Button size="sm" variant="outline" onClick={() => showTasks('all')}>Manage tasks</Button>
          </div>
          {priorities.length ? <><p className="mt-2 text-sm text-neutral-600">Up to five open tasks due by Sunday, including overdue work.</p>{taskList(priorities)}</> :
            <p className="mt-2 text-sm text-neutral-600">No open tasks are due by Sunday.{taskGroups.undated.length > 0 && " Add due dates to include tasks here."}</p>}
        </section>
        <div className="admin-panel flex flex-wrap items-center justify-between gap-3 p-4">
          <div><h2 className="text-base font-semibold">Programme calendar</h2>
            <p className="text-sm text-neutral-600">Draft activities for 2027.</p></div>
          <div className="flex flex-wrap items-center gap-x-4">
            <button type="button" className="min-h-11 text-sm underline underline-offset-4" onClick={() => setTab('calendar')}>View plan</button>
            <Link className="inline-flex min-h-11 items-center text-sm underline underline-offset-4" href="/admin/events">Events &amp; invitations</Link>
          </div>
        </div>
      </div>}
      {tab === 'tasks' && <div className="space-y-4">{formOpen && <form onSubmit={save} className="admin-panel grid gap-4 p-4"><h2 className="text-lg font-semibold">{editing ? 'Edit task' : 'Add a task'}</h2><label className="block text-sm">Action<input required maxLength={240} className={field} value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} /></label><label className="block text-sm">Programme<input required maxLength={160} className={field} value={draft.programme} onChange={(e) => setDraft({ ...draft, programme: e.target.value })} /></label><label className="block text-sm">Accountable owner<input maxLength={120} className={field} value={draft.owner} onChange={(e) => setDraft({ ...draft, owner: e.target.value })} /></label><label className="block text-sm">Due date<input type="date" className={field} value={draft.due_date || ''} onChange={(e) => setDraft({ ...draft, due_date: e.target.value || null })} /></label><label className="block text-sm">Priority<select className={field} value={draft.priority} onChange={(e) => setDraft({ ...draft, priority: e.target.value as Task['priority'] })}><option value="P0">P0 · Critical</option><option value="P1">P1 · High</option><option value="P2">P2 · Later</option></select></label><label className="block text-sm">Status<select className={field} value={draft.status} onChange={(e) => setDraft({ ...draft, status: e.target.value as Task['status'] })}>{Object.entries(labels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label><label className="block text-sm">Blocker or decision needed<textarea maxLength={1000} className={field} value={draft.blocker} onChange={(e) => setDraft({ ...draft, blocker: e.target.value })} /></label><div className="flex gap-3"><Button type="submit" disabled={saving}>{saving ? 'Saving…' : 'Save task'}</Button><button type="button" onClick={() => { setEditing(null); setDraft(empty); setFormOpen(false) }} className="min-h-11 px-3 text-sm" disabled={saving}>Cancel</button></div></form>}
        <section className="admin-panel p-4">
          <div className="flex flex-wrap items-end justify-between gap-3">
            <label className="grid gap-1 text-sm">Show tasks
              <select value={filter} onChange={event => setFilter(event.target.value as TaskFilter)} className="border bg-white px-3">
                {Object.entries(taskFilters).map(([key, label]) => <option key={key} value={key}>{label} ({taskGroups[key as TaskFilter].length})</option>)}
              </select>
            </label>
            {!formOpen && <Button onClick={() => setFormOpen(true)}>Add a task</Button>}
          </div>
          {taskList(taskGroups[filter])}
        </section></div>}
    </>}
    </>}
      {tab === 'calendar' && <PlanningCalendar />}
      {tab === 'programmes' && <ProgrammeRegister />}
      {tab === 'partners' && <Records key="partners" kind="partner" />}
      {tab === 'impact' && <Records key="impact" kind="outcome" />}
      {tab === 'interests' && <Interests />}
      {tab === 'reports' && <Reports />}
  </div>
}
