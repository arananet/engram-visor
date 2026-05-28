// Types modelled from engram's observation-based memory schema
// (https://github.com/Gentleman-Programming/engram). Engram stores
// memories as Observations with what/why/where/learned metadata,
// grouped by Topic, ordered by Session, with optional Conflict edges.

export interface Observation {
  id: string;
  title: string;
  content: string;
  content_type?: string;
  topic: string;
  session_id?: string;
  what?: string;
  why?: string;
  where?: string;
  learned?: string;
  created_at: string;
}

export interface Topic {
  name: string;
  count?: number;
}

export interface Session {
  id: string;
  started_at: string;
  ended_at?: string;
  label?: string;
}

export interface ConflictRelation {
  observation_a: string;
  observation_b: string;
  kind?: string;
}

export interface MemorySnapshot {
  observations: Observation[];
  topics: Topic[];
  sessions: Session[];
  conflicts: ConflictRelation[];
}
