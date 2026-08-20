"use client";

import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { TrendPoint } from "@/lib/student-dashboard";

export function GradeTrendChart({ trend }: { trend: TrendPoint[] }) {
  const data = trend.map((point) => ({
    weekLabel: point.weekLabel,
    "Voto di gruppo": point.groupScore,
    "Voto individuale": point.individualScore,
  }));

  return (
    <ResponsiveContainer width="100%" height={300}>
      <LineChart data={data}>
        <CartesianGrid strokeDasharray="3 3" />
        <XAxis dataKey="weekLabel" />
        <YAxis />
        <Tooltip />
        <Line type="monotone" dataKey="Voto di gruppo" stroke="#2563eb" connectNulls />
        <Line type="monotone" dataKey="Voto individuale" stroke="#16a34a" connectNulls />
      </LineChart>
    </ResponsiveContainer>
  );
}
