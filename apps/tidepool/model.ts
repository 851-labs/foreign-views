import type { TidePlotSample } from "./foreign-views.generated";

// Fictional harbors and a repeating curve, with no live marine data.
export const harbors = [
  { name: "Cypress Cove", peak: 200, amplitude: 0.93, inequality: 0.33 },
  { name: "Driftwood Bay", peak: 92, amplitude: 0.73, inequality: -0.19 },
  { name: "North Inlet", peak: 268, amplitude: 1.12, inequality: 0.21 },
] as const;

// Quarter-hour samples. The last sample closes the chart at midnight.
export function samples(harbor: number): TidePlotSample[] {
  const { peak, amplitude, inequality } = harbors[harbor];
  return Array.from({length: 97}, (_, index) => {
    const minute = index * 15;
    const angle = (minute - peak) * Math.PI / 360;
    const water = 1.54 + amplitude * Math.cos(angle) - inequality * Math.cos(angle / 2 + 0.25)
      + 0.075 * Math.sin(2*angle);
    return { minute, height: Math.round(water * 1000) / 1000 };
  });
}

export const height = (value: number, feet: boolean) =>
  (feet ? value/0.3048 : value).toFixed(2);

export function time(minute: number) {
  return [Math.floor(minute / 60), minute % 60].map(n => String(n).padStart(2,"0")).join(":");
}

export function risingAt(day: TidePlotSample[], index: number) {
  return day[Math.min(day.length-1, index+1)].height > day[Math.max(0, index-1)].height;
}

export function turns(day: TidePlotSample[]) {
  return day.flatMap(({height, minute}, i) => {
    if (i === 0 || i === day.length-1) return [];
    const high = height > day[i-1].height && height >= day[i+1].height;
    const low = height < day[i-1].height && height <= day[i+1].height;
    return high || low ? [{ height, minute, high }] : [];
  });
}
