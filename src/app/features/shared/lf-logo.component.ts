import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';

@Component({
  selector: 'app-lf-logo',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <a
      routerLink="/"
      aria-label="FitTracker LF Home"
      class="spring-interact relative flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-sm border border-primary/60 bg-surface-container shadow-[0_0_16px_rgba(6,182,212,0.28)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
    >
      <!-- Faint internal scanline sheen -->
      <span
        aria-hidden="true"
        class="crt-scanlines pointer-events-none absolute inset-0 opacity-60"
      ></span>

      <!-- Fused & Intertwined Racing/Cyberpunk "LF" Monogram with Real-Time Glitch + Chromatic Aberration -->
      <span class="relative block h-8 w-9">
        <!-- Cyan Chromatic Aberration Ghost -->
        <svg
          aria-hidden="true"
          viewBox="0 0 44 36"
          class="lf-glitch-cyan pointer-events-none absolute inset-0 h-full w-full"
          fill="none"
        >
          <!-- Fused Racing L + F (slanted & interlocked) -->
          <path
            d="M7 5H13.5L9.8 24.5H20.5L18.8 31H3.2L7 5Z"
            fill="#06B6D4"
          />
          <path
            d="M17.8 5H39.5L37.8 11.2H24.2L22.9 16.4H34.8L33.2 22.2H21.6L19.6 31H13.1L17.8 5Z"
            fill="#06B6D4"
          />
          <!-- Speed slash cutout accent -->
          <path d="M12.5 18.5L26.5 14.5L25.4 18.2L11.5 22.2Z" fill="#06B6D4" />
        </svg>

        <!-- Magenta Chromatic Aberration Ghost -->
        <svg
          aria-hidden="true"
          viewBox="0 0 44 36"
          class="lf-glitch-magenta pointer-events-none absolute inset-0 h-full w-full"
          fill="none"
        >
          <path
            d="M7 5H13.5L9.8 24.5H20.5L18.8 31H3.2L7 5Z"
            fill="#EC4899"
          />
          <path
            d="M17.8 5H39.5L37.8 11.2H24.2L22.9 16.4H34.8L33.2 22.2H21.6L19.6 31H13.1L17.8 5Z"
            fill="#EC4899"
          />
          <path d="M12.5 18.5L26.5 14.5L25.4 18.2L11.5 22.2Z" fill="#EC4899" />
        </svg>

        <!-- Core Neon Cyan -> Laser Amber Monogram -->
        <svg
          aria-hidden="true"
          viewBox="0 0 44 36"
          class="lf-glitch-core relative h-full w-full drop-shadow-[0_0_8px_rgba(6,182,212,0.55)]"
          fill="none"
        >
          <defs>
            <linearGradient
              id="lf-racing-core"
              x1="3"
              y1="5"
              x2="40"
              y2="31"
              gradientUnits="userSpaceOnUse"
            >
              <stop offset="0%" stop-color="#06B6D4" />
              <stop offset="52%" stop-color="#67E8F9" />
              <stop offset="100%" stop-color="#F59E0B" />
            </linearGradient>
            <linearGradient
              id="lf-racing-bridge"
              x1="12"
              y1="14"
              x2="35"
              y2="23"
              gradientUnits="userSpaceOnUse"
            >
              <stop offset="0%" stop-color="#F59E0B" />
              <stop offset="100%" stop-color="#EC4899" />
            </linearGradient>
          </defs>

          <!-- Racing L (angled spine + base bar) -->
          <path
            d="M7 5H13.5L9.8 24.5H20.5L18.8 31H3.2L7 5Z"
            fill="url(#lf-racing-core)"
          />
          <!-- Intertwined Racing F (overlapping L foot with sharp cyber bevel) -->
          <path
            d="M17.8 5H39.5L37.8 11.2H24.2L22.9 16.4H34.8L33.2 22.2H21.6L19.6 31H13.1L17.8 5Z"
            fill="url(#lf-racing-core)"
          />
          <!-- Interlocking racing speed bridge uniting L & F -->
          <path
            d="M11.6 19.2L26.8 15.2L25.8 18.6L10.8 22.6Z"
            fill="url(#lf-racing-bridge)"
          />
        </svg>
      </span>
    </a>
  `,
})
export class LfLogoComponent {}
