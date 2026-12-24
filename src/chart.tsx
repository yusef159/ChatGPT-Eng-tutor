import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import type { ScorePoint, Skill } from '../shared/types.js'
import { colors, dayLabel, labels } from './components.js'

export default function ChartCanvas({ points, bucket, active }: { points: ScorePoint[]; bucket: string; active: readonly Skill[] }) {
  return <ResponsiveContainer width="100%" height="100%" minWidth={0}>
    <LineChart data={points} margin={{ left: -18, right: 12, top: 8, bottom: 0 }}>
      <CartesianGrid vertical={false} stroke="var(--line)" strokeDasharray="4 5" />
      <XAxis axisLine={false} tickLine={false} tick={{ fill: 'var(--muted)', fontSize: 11 }} dataKey="date" minTickGap={28} tickFormatter={value => dayLabel(value, bucket === 'Monthly' ? { month: 'short', year: '2-digit' } : undefined)} />
      <YAxis axisLine={false} tickLine={false} tick={{ fill: 'var(--muted)', fontSize: 11 }} ticks={[0, 25, 50, 75, 100]} domain={[0, 100]} />
      <Tooltip contentStyle={{ background: 'var(--surface)', borderColor: 'var(--line)', borderRadius: 12 }} labelFormatter={value => dayLabel(String(value))} />
      {active.map(skill => <Line key={skill} type="linear" dataKey={skill} name={labels[skill]} stroke={colors[skill]} strokeWidth={2.75} dot={{ r: 3, fill: colors[skill] }} activeDot={{ r: 5 }} isAnimationActive={false} />)}
    </LineChart>
  </ResponsiveContainer>
}
