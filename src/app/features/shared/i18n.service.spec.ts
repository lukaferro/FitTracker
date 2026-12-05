import { TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it } from 'vitest';
import { I18nService, LANG_STORAGE_KEY } from './i18n.service';

describe('I18nService', () => {
  beforeEach(() => {
    localStorage.removeItem(LANG_STORAGE_KEY);
    TestBed.configureTestingModule({});
  });

  it('defaults to Italian and translates labels accurately', () => {
    const service = TestBed.inject(I18nService);
    expect(service.lang()).toBe('it');
    expect(service.t('nav.scores')).toBe('STORICO');
    expect(service.t('home.startMission')).toBe('INIZIA MISSIONE');
  });

  it('toggles between Italian and English and persists in localStorage', () => {
    const service = TestBed.inject(I18nService);
    service.toggleLang();

    expect(service.lang()).toBe('en');
    expect(localStorage.getItem(LANG_STORAGE_KEY)).toBe('en');
    expect(service.t('nav.scores')).toBe('SCORES');
    expect(service.t('home.startMission')).toBe('START MISSION');

    service.toggleLang();
    expect(service.lang()).toBe('it');
    expect(localStorage.getItem(LANG_STORAGE_KEY)).toBe('it');
  });

  it('restores saved language preference from localStorage on creation', () => {
    localStorage.setItem(LANG_STORAGE_KEY, 'en');
    const freshService = new I18nService();
    expect(freshService.lang()).toBe('en');
    expect(freshService.t('char.addGearBtn')).toBe('+ ADD CUSTOM GEAR');
  });
});
