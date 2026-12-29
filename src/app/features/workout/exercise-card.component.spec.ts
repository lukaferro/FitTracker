import { ComponentFixture, TestBed } from '@angular/core/testing';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ActiveSetRow, Exercise } from '../../core/models';
import { ExerciseCatalogService } from '../../core/services/exercise-catalog.service';
import { ExerciseCardComponent } from './exercise-card.component';

function makeExercise(overrides: Partial<Exercise> = {}): Exercise {
  return {
    id: 'ex-1',
    workout_id: 'wrk-1',
    name: 'Alzate laterali',
    muscle_group: 'Spalle',
    target_sets: 3,
    target_reps: '12-15',
    rest_seconds: 60,
    notes: null,
    order_index: 1,
    created_at: '2026-12-01T10:00:00Z',
    variants: [],
    ...overrides,
  };
}

describe('ExerciseCardComponent variant select dropdown (#21)', () => {
  let fixture: ComponentFixture<ExerciseCardComponent>;
  let component: ExerciseCardComponent;
  let root: HTMLElement;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ExerciseCardComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(ExerciseCardComponent);
    component = fixture.componentInstance;
    root = fixture.nativeElement as HTMLElement;
    fixture.componentRef.setInput('exercise', makeExercise());
    fixture.componentRef.setInput('sets', [] as ActiveSetRow[]);
  });

  it('renders a single compact select trigger when 3+ variants are available and keeps menu closed', () => {
    fixture.componentRef.setInput('availableVariants', [
      'Ai cavi',
      'Ai manubri',
      'Alla macchina',
    ]);
    fixture.detectChanges();

    const trigger = root.querySelector('[data-testid="variant-select-trigger"]');
    const menu = root.querySelector('[data-testid="variant-select-menu"]');

    expect(trigger).not.toBeNull();
    expect(trigger?.textContent).toContain('Alzate laterali');
    expect(trigger?.textContent).toContain('4');
    expect(menu).toBeNull();
  });

  it('opens dropdown menu with primary, all variants, and add action when trigger is clicked', () => {
    fixture.componentRef.setInput('availableVariants', [
      'Ai cavi',
      'Ai manubri',
      'Alla macchina',
    ]);
    fixture.detectChanges();

    const trigger = root.querySelector(
      '[data-testid="variant-select-trigger"]'
    ) as HTMLButtonElement;
    trigger.click();
    fixture.detectChanges();

    const menu = root.querySelector('[data-testid="variant-select-menu"]');
    const primary = root.querySelector('[data-testid="variant-option-primary"]');
    const items = root.querySelectorAll('[data-testid="variant-option-item"]');
    const addOpt = root.querySelector('[data-testid="variant-option-add"]');

    expect(menu).not.toBeNull();
    expect(primary).not.toBeNull();
    expect(items.length).toBe(3);
    expect(addOpt).not.toBeNull();
  });

  it('emits variantSelected and closes dropdown when an option is chosen', () => {
    const emitSpy = vi.spyOn(component.variantSelected, 'emit');
    fixture.componentRef.setInput('availableVariants', [
      'Ai cavi',
      'Ai manubri',
    ]);
    fixture.detectChanges();

    const trigger = root.querySelector(
      '[data-testid="variant-select-trigger"]'
    ) as HTMLButtonElement;
    trigger.click();
    fixture.detectChanges();

    const items = root.querySelectorAll('[data-testid="variant-option-item"]');
    (items[1] as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(emitSpy).toHaveBeenCalledWith('Ai manubri');
    expect(root.querySelector('[data-testid="variant-select-menu"]')).toBeNull();
  });

  it('closes dropdown and opens ad-hoc variant form when add option is clicked', () => {
    fixture.componentRef.setInput('availableVariants', ['Ai cavi']);
    fixture.detectChanges();

    const trigger = root.querySelector(
      '[data-testid="variant-select-trigger"]'
    ) as HTMLButtonElement;
    trigger.click();
    fixture.detectChanges();

    const addOpt = root.querySelector(
      '[data-testid="variant-option-add"]'
    ) as HTMLButtonElement;
    addOpt.click();
    fixture.detectChanges();

    expect(root.querySelector('[data-testid="variant-select-menu"]')).toBeNull();
    expect(root.querySelector('input[type="text"]')).not.toBeNull();
  });

  it('shows inline + Variante button on action strip and hides dropdown when 0 variants exist', () => {
    fixture.componentRef.setInput('availableVariants', []);
    fixture.detectChanges();

    expect(root.querySelector('[data-testid="variant-select-trigger"]')).toBeNull();
    expect(root.querySelector('[data-testid="variant-add-inline"]')).not.toBeNull();
  });

  it('emits guideRequested instead of rendering the guide modal inside the card (#22)', () => {
    const catalog = TestBed.inject(ExerciseCatalogService);
    const catalogEntry = {
      id: '0334',
      n: 'dumbbell lateral raise',
      c: 'shoulders',
      e: 'dumbbell',
      t: 'delts',
      s: ['traps'],
      m: '0334.gif',
      i: '0334.jpg',
      it: ['Alza i manubri lateralmente.'],
      en: ['Raise dumbbells laterally.'],
    };
    catalog.setCatalogForTesting([catalogEntry]);

    const spy = vi.spyOn(component.guideRequested, 'emit');
    fixture.detectChanges();

    const guideBtn = root.querySelector(
      '[data-testid="exercise-guide-btn"]'
    ) as HTMLButtonElement | null;
    expect(guideBtn).not.toBeNull();

    guideBtn!.click();
    fixture.detectChanges();

    expect(spy).toHaveBeenCalledTimes(1);
    expect(spy).toHaveBeenCalledWith({
      exercise: makeExercise(),
      catalogEntry,
    });
    expect(root.querySelector('app-exercise-guide-modal')).toBeNull();
  });

  it('always saves new variants without a checkbox (#23)', () => {
    const spy = vi.spyOn(component.adHocVariantAdded, 'emit');
    fixture.componentRef.setInput('availableVariants', []);
    fixture.detectChanges();

    (root.querySelector('[data-testid="variant-add-inline"]') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(root.querySelector('input[type="checkbox"]')).toBeNull();

    const input = root.querySelector('input[type="text"]') as HTMLInputElement;
    input.value = 'Alzate al cavo basso';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    const buttons = Array.from(root.querySelectorAll('button'));
    const applyBtn = buttons.find((b) =>
      (b.textContent ?? '').toLowerCase().includes('applica') ||
      (b.textContent ?? '').toLowerCase().includes('apply')
    ) as HTMLButtonElement;
    applyBtn.click();
    fixture.detectChanges();

    expect(spy).toHaveBeenCalledWith({
      name: 'Alzate al cavo basso',
      saveToPlan: true,
    });
  });

  it('renames a variant inline inside the dropdown (#23)', () => {
    const spy = vi.spyOn(component.variantRenamed, 'emit');
    fixture.componentRef.setInput('availableVariants', ['Ai cavi', 'Ai manubri']);
    fixture.detectChanges();

    (root.querySelector('[data-testid="variant-select-trigger"]') as HTMLButtonElement).click();
    fixture.detectChanges();

    const editBtns = root.querySelectorAll('[data-testid="variant-edit-btn"]');
    (editBtns[0] as HTMLButtonElement).click();
    fixture.detectChanges();

    const renameInput = root.querySelector(
      '[data-testid="variant-rename-input"]'
    ) as HTMLInputElement;
    expect(renameInput).not.toBeNull();
    expect(renameInput.value).toBe('Ai cavi');

    renameInput.value = 'Cavo basso singolo';
    renameInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    (root.querySelector('[data-testid="variant-rename-save"]') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(spy).toHaveBeenCalledWith({
      oldName: 'Ai cavi',
      newName: 'Cavo basso singolo',
    });
    expect(root.querySelector('[data-testid="variant-rename-row"]')).toBeNull();
  });

  it('deletes a variant with inline confirmation inside the dropdown (#23)', () => {
    const spy = vi.spyOn(component.variantDeleted, 'emit');
    fixture.componentRef.setInput('availableVariants', ['Ai cavi', 'Ai manubri']);
    fixture.detectChanges();

    (root.querySelector('[data-testid="variant-select-trigger"]') as HTMLButtonElement).click();
    fixture.detectChanges();

    const deleteBtns = root.querySelectorAll('[data-testid="variant-delete-btn"]');
    (deleteBtns[1] as HTMLButtonElement).click();
    fixture.detectChanges();

    const confirmBtn = root.querySelector(
      '[data-testid="variant-delete-confirm"]'
    ) as HTMLButtonElement;
    expect(confirmBtn).not.toBeNull();
    confirmBtn.click();
    fixture.detectChanges();

    expect(spy).toHaveBeenCalledWith('Ai manubri');
    expect(root.querySelector('[data-testid="variant-delete-confirm-row"]')).toBeNull();
  });
});
