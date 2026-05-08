"use client";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { useState } from "react";

const schema = z.object({
  issueType:   z.enum(["ACCIDENT","FLOODING","ROAD_CLOSURE","POTHOLE","CONSTRUCTION","SIGNAL_FAILURE","OTHER"]),
  description: z.string().min(10, "Please describe the issue (min 10 characters)"),
  severity:    z.number().min(1).max(5),
  lat:         z.number(),
  lon:         z.number(),
  roadName:    z.string().optional(),
});

type FormData = z.infer<typeof schema>;

const ISSUE_OPTIONS = [
  { value: "ACCIDENT",       label: "🚗 Accident",       color: "#ef4444" },
  { value: "FLOODING",       label: "🌊 Flooding",        color: "#3b82f6" },
  { value: "ROAD_CLOSURE",   label: "🚧 Road Closure",    color: "#f97316" },
  { value: "POTHOLE",        label: "⚠️ Pothole",          color: "#eab308" },
  { value: "CONSTRUCTION",   label: "🏗️ Construction",    color: "#8b5cf6" },
  { value: "SIGNAL_FAILURE", label: "🚦 Signal Failure",  color: "#06b6d4" },
  { value: "OTHER",          label: "📍 Other",           color: "#6b7280" },
];

export function CrowdReportForm({ onSuccess }: { onSuccess?: () => void }) {
  const [submitted, setSubmitted] = useState(false);
  const [gpsLoading, setGpsLoading] = useState(false);

  const { register, handleSubmit, setValue, watch, formState: { errors, isSubmitting } } =
    useForm<FormData>({
      resolver: zodResolver(schema),
      defaultValues: { severity: 2, lat: 12.9716, lon: 77.5946 },
    });

  const severity = watch("severity");

  // Use browser GPS
  const getLocation = () => {
    setGpsLoading(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setValue("lat", pos.coords.latitude);
        setValue("lon", pos.coords.longitude);
        setGpsLoading(false);
      },
      () => setGpsLoading(false)
    );
  };

  const onSubmit = async (data: FormData) => {
    const sessionId = localStorage.getItem("smf_session") ??
      (() => { const id = crypto.randomUUID(); localStorage.setItem("smf_session", id); return id; })();

    const res = await fetch("/api/crowd-reports", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...data, sessionId }),
    });

    if (res.ok) { setSubmitted(true); onSuccess?.(); }
  };

  if (submitted) {
    return (
      <div className="flex flex-col items-center justify-center py-10 text-center gap-3">
        <div className="text-4xl">✅</div>
        <p className="text-white font-semibold">Report submitted!</p>
        <p className="text-gray-400 text-sm">Your report will help other commuters.</p>
        <button
          onClick={() => setSubmitted(false)}
          className="mt-2 text-sm text-indigo-400 hover:text-indigo-300 underline"
        >
          Submit another
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
      {/* Issue Type Grid */}
      <div>
        <label className="block text-xs font-medium text-gray-400 uppercase tracking-wider mb-2">
          Issue Type
        </label>
        <div className="grid grid-cols-2 gap-2">
          {ISSUE_OPTIONS.map(opt => (
            <label key={opt.value} className="cursor-pointer">
              <input type="radio" value={opt.value} {...register("issueType")} className="sr-only" />
              <div
                className={`text-xs px-3 py-2 rounded-lg border transition-all text-center
                  ${watch("issueType") === opt.value
                    ? "border-current text-white font-medium"
                    : "border-white/10 text-gray-400 hover:border-white/30"
                  }`}
                style={watch("issueType") === opt.value
                  ? { borderColor: opt.color, backgroundColor: `${opt.color}20`, color: opt.color }
                  : {}
                }
              >
                {opt.label}
              </div>
            </label>
          ))}
        </div>
        {errors.issueType && <p className="text-xs text-red-400 mt-1">{errors.issueType.message}</p>}
      </div>

      {/* Description */}
      <div>
        <label className="block text-xs font-medium text-gray-400 uppercase tracking-wider mb-1">
          Description
        </label>
        <textarea
          {...register("description")}
          rows={3}
          placeholder="Describe what you're seeing..."
          className="w-full bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-sm text-white
                     placeholder:text-gray-600 focus:outline-none focus:border-indigo-500/50
                     resize-none transition-colors"
        />
        {errors.description && <p className="text-xs text-red-400 mt-1">{errors.description.message}</p>}
      </div>

      {/* Severity Slider */}
      <div>
        <label className="block text-xs font-medium text-gray-400 uppercase tracking-wider mb-1">
          Severity: {["", "Minor", "Low", "Moderate", "High", "Critical"][severity]}
        </label>
        <input
          type="range" min={1} max={5} step={1}
          {...register("severity", { valueAsNumber: true })}
          className="w-full accent-indigo-500"
        />
        <div className="flex justify-between text-xs text-gray-600 mt-0.5">
          <span>Minor</span><span>Critical</span>
        </div>
      </div>

      {/* Road Name + GPS */}
      <div>
        <label className="block text-xs font-medium text-gray-400 uppercase tracking-wider mb-1">
          Road Name (optional)
        </label>
        <div className="flex gap-2">
          <input
            type="text"
            {...register("roadName")}
            placeholder="e.g. Outer Ring Road"
            className="flex-1 bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-sm
                       text-white placeholder:text-gray-600 focus:outline-none focus:border-indigo-500/50"
          />
          <button
            type="button" onClick={getLocation} disabled={gpsLoading}
            className="px-3 py-2 rounded-lg bg-white/10 hover:bg-white/15 text-xs text-gray-300
                       border border-white/10 transition-colors disabled:opacity-50 whitespace-nowrap"
          >
            {gpsLoading ? "..." : "📍 GPS"}
          </button>
        </div>
      </div>

      {/* Submit */}
      <button
        type="submit" disabled={isSubmitting}
        className="w-full py-2.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-50
                   text-white text-sm font-semibold transition-colors"
        // WCAG: contrast ratio > 4.5:1 — white on indigo-600 ✓
      >
        {isSubmitting ? "Submitting…" : "Submit Report"}
      </button>
    </form>
  );
}