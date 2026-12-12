import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthService } from '../../core/services/auth.service';
import { LoginComponent } from './login.component';

describe('LoginComponent', () => {
  const signInMock = vi.fn();

  beforeEach(async () => {
    signInMock.mockReset();

    await TestBed.configureTestingModule({
      imports: [LoginComponent],
      providers: [
        provideRouter([]),
        {
          provide: AuthService,
          useValue: {
            isLoading: signal(false),
            signIn: signInMock,
          },
        },
      ],
    }).compileComponents();
  });

  it('renders email and password login form with no signup option', async () => {
    const fixture = TestBed.createComponent(LoginComponent);
    await fixture.whenStable();

    const el = fixture.nativeElement as HTMLElement;
    const emailInput = el.querySelector('input[type="email"]');
    const passwordInput = el.querySelector('input[type="password"]');
    const submitBtn = el.querySelector('button[type="submit"]');

    expect(emailInput).not.toBeNull();
    expect(passwordInput).not.toBeNull();
    expect(submitBtn).not.toBeNull();

    const text = (el.textContent ?? '').toLowerCase();
    expect(text).not.toContain('registrati');
    expect(text).not.toContain('sign up');
    expect(text).not.toContain('crea account');
  });

  it('submits credentials to AuthService and navigates home on success', async () => {
    signInMock.mockResolvedValue({ error: null });

    const fixture = TestBed.createComponent(LoginComponent);
    const router = TestBed.inject(Router);
    const navigateSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    await fixture.whenStable();

    const el = fixture.nativeElement as HTMLElement;
    const emailInput = el.querySelector('input[type="email"]') as HTMLInputElement;
    const passwordInput = el.querySelector(
      'input[type="password"]'
    ) as HTMLInputElement;
    const form = el.querySelector('form') as HTMLFormElement;

    emailInput.value = 'me@fittracker.it';
    emailInput.dispatchEvent(new Event('input'));
    passwordInput.value = 'my-secret';
    passwordInput.dispatchEvent(new Event('input'));

    form.dispatchEvent(new Event('submit'));
    await fixture.whenStable();

    expect(signInMock).toHaveBeenCalledWith('me@fittracker.it', 'my-secret');
    expect(navigateSpy).toHaveBeenCalledWith(['/']);
  });

  it('displays error message when login fails and stays on login page', async () => {
    signInMock.mockResolvedValue({ error: 'Email o password non valide.' });

    const fixture = TestBed.createComponent(LoginComponent);
    const router = TestBed.inject(Router);
    const navigateSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);
    await fixture.whenStable();

    const el = fixture.nativeElement as HTMLElement;
    const form = el.querySelector('form') as HTMLFormElement;
    form.dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    fixture.detectChanges();

    const alert = el.querySelector('[role="alert"]');
    expect(alert?.textContent).toContain('Email o password non valide.');
    expect(navigateSpy).not.toHaveBeenCalled();
  });
});
