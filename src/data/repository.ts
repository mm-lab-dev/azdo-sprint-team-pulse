import type { Revision } from "../domain/progress";
import type { MemberCapacity, TeamCalendar } from "../domain/capacity";
import type { Settings } from "../dashboard/settings";

export interface Choice {
  id: string;
  name: string;
}
export interface Iteration extends Choice {
  path: string;
  start: string;
  finish: string;
}
export interface PulseData {
  teamName: string;
  sprintName: string;
  days: string[];
  asOf: string;
  members: Map<string, string>;
  capacities: Map<string, MemberCapacity>;
  calendar: TeamCalendar;
  revisions: Revision[];
  demo: boolean;
}
export interface PulseRepository {
  teams(): Promise<Choice[]>;
  iterations(teamId: string): Promise<Iteration[]>;
  members(teamId: string, iterationId?: string): Promise<Choice[]>;
  load(settings: Settings): Promise<PulseData>;
  openWidget?(settings: Settings): Promise<WidgetSession>;
}

/** One immutable report cutoff; histories live only until refresh/disposal. */
export interface WidgetSession {
  data: PulseData;
  signal: AbortSignal;
  loadMember(id: string): Promise<PulseData>;
  dispose(): void;
}
