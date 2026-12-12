import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  effect,
  inject,
  input,
  model,
  signal,
} from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

import { searchStations, type SearchableStation } from '../core/station-search';

let nextId = 0;

/**
 * An accessible station combobox over {@link searchStations}, generic so the national and the
 * Ile-de-France stations are picked the same way.
 */
@Component({
  selector: 'rh-station-field',
  host: {
    class: 'block',
    '(document:pointerdown)': 'onDocumentPointerDown($event)',
  },
  imports: [TranslocoPipe],
  template: `
    <div class="relative">
      <label [for]="inputId" class="mb-1 block text-sm font-medium text-content">
        {{ label() }}
      </label>
      <div class="relative">
        <input
          #inputRef
          [id]="inputId"
          type="text"
          role="combobox"
          class="w-full border border-border bg-surface px-3 py-2 pr-8 text-sm text-content placeholder:text-content-subtle disabled:cursor-not-allowed disabled:text-content-subtle"
          [attr.aria-expanded]="open()"
          [attr.aria-controls]="listId"
          aria-autocomplete="list"
          [attr.aria-activedescendant]="activeDescendant()"
          [value]="query()"
          [placeholder]="'railhunter.trips.stationPlaceholder' | transloco"
          [disabled]="disabled()"
          (focus)="openList()"
          (input)="onInput($event)"
          (keydown)="onKeydown($event)"
        />
        @if (query() !== '' && !disabled()) {
          <button
            type="button"
            class="absolute right-1.5 top-1/2 grid size-6 -translate-y-1/2 place-items-center text-content-subtle hover:text-content"
            [attr.aria-label]="'railhunter.trips.clearStation' | transloco"
            (click)="clear()"
          >
            ×
          </button>
        }
      </div>
      @if (open() && !disabled()) {
        <ul
          [id]="listId"
          role="listbox"
          class="absolute left-0 right-0 top-full z-10 mt-1 max-h-56 overflow-y-auto border border-border bg-surface p-1"
        >
          @if (suggestions().length === 0) {
            <li class="px-3 py-2 text-sm text-content-muted">
              {{ 'railhunter.trips.noStationFound' | transloco }}
            </li>
          } @else {
            @for (station of suggestions(); track station.id; let i = $index) {
              <li
                role="option"
                [id]="optionId(i)"
                class="cursor-pointer px-3 py-2 text-sm text-content"
                [class.bg-surface-sunken]="i === active()"
                [attr.aria-selected]="i === active()"
                (click)="select(station)"
                (mouseenter)="active.set(i)"
              >
                {{ station.name }}
              </li>
            }
          }
        </ul>
      }
    </div>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StationField<T extends SearchableStation> {
  private readonly host = inject(ElementRef<HTMLElement>);

  /** The stations to choose among. */
  readonly stations = input.required<readonly T[]>();
  /** The visible label of the field. */
  readonly label = input.required<string>();
  /** The chosen station, `null` when none is. */
  readonly value = model<T | null>(null);
  /** A station id kept out of the suggestions, typically the other end of the journey. */
  readonly excludeId = input<string | null | undefined>(undefined);
  readonly disabled = input(false);

  protected readonly query = signal('');
  protected readonly open = signal(false);
  protected readonly active = signal(0);

  protected readonly inputId = `rh-station-input-${nextId++}`;
  protected readonly listId = `rh-station-list-${nextId++}`;

  protected readonly suggestions = computed(() => {
    const excluded = this.excludeId();
    const stations =
      excluded === null || excluded === undefined
        ? this.stations()
        : this.stations().filter((station) => station.id !== excluded);
    return searchStations(stations, this.query(), 14);
  });

  protected readonly activeDescendant = computed(() => {
    if (!this.open() || this.suggestions().length === 0) return null;
    return this.optionId(Math.min(this.active(), this.suggestions().length - 1));
  });

  constructor() {
    effect(() => {
      const station = this.value();
      this.query.set(station?.name ?? '');
    });
    effect(() => {
      const last = this.suggestions().length - 1;
      this.active.update((index) => Math.min(index, Math.max(0, last)));
    });
  }

  protected optionId(index: number): string {
    return `${this.listId}-option-${index}`;
  }

  protected openList(): void {
    if (!this.disabled()) this.open.set(true);
  }

  protected onInput(event: Event): void {
    if (this.disabled()) return;
    const text = (event.target as HTMLInputElement).value;
    this.query.set(text);
    this.active.set(0);
    this.open.set(true);
  }

  protected onKeydown(event: KeyboardEvent): void {
    if (this.disabled()) return;
    const last = this.suggestions().length - 1;
    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault();
        this.open.set(true);
        this.active.update((index) => Math.min(last, index + 1));
        break;
      case 'ArrowUp':
        event.preventDefault();
        this.open.set(true);
        this.active.update((index) => Math.max(0, index - 1));
        break;
      case 'Enter':
        if (this.open()) {
          event.preventDefault();
          const station = this.suggestions()[this.active()];
          if (station !== undefined) this.select(station);
        }
        break;
      case 'Escape':
        if (!this.open()) break;
        // The first Escape closes the list, not the dialog around it.
        event.preventDefault();
        event.stopPropagation();
        this.close();
        break;
      case 'Tab':
        this.close();
        break;
    }
  }

  protected select(station: T): void {
    this.value.set(station);
    this.active.set(0);
    this.close();
  }

  protected clear(): void {
    this.value.set(null);
    this.query.set('');
    this.active.set(0);
    this.open.set(true);
  }

  protected onDocumentPointerDown(event: PointerEvent): void {
    if (!this.host.nativeElement.contains(event.target as Node)) this.close();
  }

  /** Closes the list and shows the chosen station again: what is read is always what will be saved. */
  private close(): void {
    this.open.set(false);
    this.query.set(this.value()?.name ?? '');
  }
}
