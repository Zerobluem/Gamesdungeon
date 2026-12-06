import { Pipe, PipeTransform } from '@angular/core';

@Pipe({ name: 'playtime', standalone: true })
export class PlaytimePipe implements PipeTransform {
  transform(minutes: number | null | undefined): string {
    if (minutes === null || minutes === undefined) return 'Unrecorded';
    if (minutes === 0) return '0 hrs (Unplayed)';
    if (minutes < 60) return `${minutes} min`;
    const hours = minutes / 60;
    return `${hours >= 100 ? Math.round(hours) : hours.toFixed(1)} hrs`;
  }
}
