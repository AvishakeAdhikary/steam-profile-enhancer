"use client";
import { create } from "zustand";

export interface Job {
  id: string;
  label: string;
  stage: string;
  progress: number;
}

interface JobState {
  jobs: Job[];
  start: (label: string) => string;
  update: (id: string, stage: string, progress: number) => void;
  finish: (id: string) => void;
}

let n = 1;
export const useJobs = create<JobState>((set, get) => ({
  jobs: [],
  start: (label) => {
    const id = `job${n++}`;
    set({ jobs: [...get().jobs, { id, label, stage: "starting", progress: 0 }] });
    return id;
  },
  update: (id, stage, progress) => set({ jobs: get().jobs.map((j) => (j.id === id ? { ...j, stage, progress } : j)) }),
  finish: (id) => set({ jobs: get().jobs.filter((j) => j.id !== id) }),
}));
