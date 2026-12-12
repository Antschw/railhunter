import { Component, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHostTesting, provideTranslocoTesting } from '@antschw/schwager-app-api/testing';
import { beforeEach, describe, expect, it } from 'vitest';

import en from '../../../i18n/en.json';
import fr from '../../../i18n/fr.json';
import type { NationalStation } from '../core/models';
import { StationField } from './station-field';

function station(id: string, name: string): NationalStation {
  return {
    id,
    name,
    lon: 2.3,
    lat: 48.8,
    aliases: [],
    commune: 'Paris',
    ridership: 1000,
    region: 'IDF',
    services: [],
  };
}

const STATIONS = [
  station('paris', 'Paris Gare de Lyon'),
  station('lyon', 'Lyon Part Dieu'),
  station('lille', 'Lille Flandres'),
];

/** A wrapper counting the keys that reach it, to watch that the first Escape stays inside the field. */
@Component({
  selector: 'rh-escape-host',
  imports: [StationField],
  template: `
    <div (keydown)="onDialogKeydown($event)">
      <rh-station-field [stations]="stations" label="Departure" [(value)]="value" />
    </div>
  `,
})
class EscapeHost {
  readonly stations = STATIONS;
  readonly value = signal<NationalStation | null>(null);
  dialogKeys = 0;

  onDialogKeydown(event: Event): void {
    event.preventDefault();
    this.dialogKeys++;
  }
}

describe('StationField', () => {
  let fixture: ComponentFixture<StationField<NationalStation>>;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [StationField],
      providers: [
        provideHostTesting({}),
        provideTranslocoTesting({ 'railhunter/en': en, 'railhunter/fr': fr }),
      ],
    });
    fixture = TestBed.createComponent<StationField<NationalStation>>(StationField);
    fixture.componentRef.setInput('stations', STATIONS);
    fixture.componentRef.setInput('label', 'Departure station');
    fixture.detectChanges();
  });

  function input(): HTMLInputElement {
    return fixture.nativeElement.querySelector('input[role="combobox"]') as HTMLInputElement;
  }

  function type(text: string): void {
    const field = input();
    field.value = text;
    field.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  }

  function options(): HTMLElement[] {
    return Array.from(fixture.nativeElement.querySelectorAll('[role="option"]')) as HTMLElement[];
  }

  it('opens the listbox on focus and lists the stations', () => {
    input().dispatchEvent(new Event('focus'));
    fixture.detectChanges();

    expect(input().getAttribute('aria-expanded')).toBe('true');
    expect(options().map((option) => option.textContent?.trim())).toEqual([
      'Paris Gare de Lyon',
      'Lyon Part Dieu',
      'Lille Flandres',
    ]);
  });

  it('filters the suggestions while typing and selects with a click', () => {
    type('lil');
    expect(options().map((option) => option.textContent?.trim())).toEqual(['Lille Flandres']);

    options()[0].click();
    fixture.detectChanges();

    expect(fixture.componentInstance.value()?.id).toBe('lille');
    expect(input().value).toBe('Lille Flandres');
    expect(input().getAttribute('aria-expanded')).toBe('false');
  });

  it('moves the active option with the arrows and selects it with Enter', () => {
    type('');
    input().dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    input().dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    fixture.detectChanges();

    const activeId = input().getAttribute('aria-activedescendant');
    expect(activeId).not.toBeNull();
    expect(options()[2].id).toBe(activeId);

    input().dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    fixture.detectChanges();
    expect(fixture.componentInstance.value()?.id).toBe('lille');
  });

  it('closes with Escape and restores the selected name', () => {
    fixture.componentInstance.value.set(STATIONS[0]);
    fixture.detectChanges();

    type('xyz');
    input().dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    fixture.detectChanges();

    expect(input().getAttribute('aria-expanded')).toBe('false');
    expect(input().value).toBe('Paris Gare de Lyon');
  });

  it('shows the chosen station again when the field is left with another text', () => {
    fixture.componentInstance.value.set(STATIONS[0]);
    fixture.detectChanges();

    type('xyz');
    document.body.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    fixture.detectChanges();

    expect(input().getAttribute('aria-expanded')).toBe('false');
    expect(input().value).toBe('Paris Gare de Lyon');
  });

  it('closes the list on the first Escape without reaching the dialog', () => {
    const hostFixture = TestBed.createComponent(EscapeHost);
    hostFixture.detectChanges();
    const input = hostFixture.nativeElement.querySelector(
      'input[role="combobox"]',
    ) as HTMLInputElement;
    input.value = 'paris';
    input.dispatchEvent(new Event('input'));
    hostFixture.detectChanges();
    expect(input.getAttribute('aria-expanded')).toBe('true');

    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    hostFixture.detectChanges();

    expect(input.getAttribute('aria-expanded')).toBe('false');
    expect(hostFixture.componentInstance.dialogKeys).toBe(0);
  });

  it('excludes the station given in excludeId and clears the value', () => {
    fixture.componentRef.setInput('excludeId', 'lyon');
    type('');
    expect(options().map((option) => option.textContent?.trim())).toEqual([
      'Paris Gare de Lyon',
      'Lille Flandres',
    ]);

    fixture.componentInstance.value.set(STATIONS[0]);
    fixture.detectChanges();
    const clear = (fixture.nativeElement as HTMLElement).querySelector(
      'button[aria-label="Clear station"]',
    ) as HTMLButtonElement;
    clear.click();
    fixture.detectChanges();

    expect(fixture.componentInstance.value()).toBeNull();
    expect(input().value).toBe('');
  });

  it('shows the empty message when nothing matches and stays closed when disabled', () => {
    type(' nowhere ');
    expect(fixture.nativeElement.textContent).toContain('No matching station');

    fixture.componentRef.setInput('disabled', true);
    fixture.detectChanges();
    type('paris');
    expect(input().disabled).toBe(true);
    expect(fixture.nativeElement.querySelector('[role="listbox"]')).toBeNull();
  });
});
