import { describe, expect, it } from 'vitest';
import { ApiError, NetworkError } from '../../lib/api.js';
import { OUT, checkForm, createAuthStage, describeFailure, describeSilence, describeTable, formProgress, leavesDoubt, restingPose, safeNext } from './registration.js';

describe('form progress', () => {
  it('moves one step per finished field, not per letter', () => {
    expect(formProgress('signin', {})).toBe(0);
    expect(formProgress('signin', { email: 'ana' })).toBe(0);
    expect(formProgress('signin', { email: 'ana@home.example' })).toBe(0.5);
    expect(formProgress('signin', { email: 'ana@home.example', password: 'x' })).toBe(1);
    expect(formProgress('register', { name: 'Ana', email: 'ana@home.example', password: 'too short' })).toBeCloseTo(2 / 3);
    expect(formProgress('register', { name: 'Ana', email: 'ana@home.example', password: 'long enough' })).toBe(1);
  });
});

describe('where this device’s copy lies', () => {
  it('comes at most half way in for a filled form, further while asking, and into line only on success', () => {
    expect(restingPose({ phase: 'idle', progress: 0 })).toEqual(OUT);
    expect(restingPose({ phase: 'idle', progress: 1 }).xPercent).toBeCloseTo(OUT.xPercent / 2);
    expect(Math.abs(restingPose({ phase: 'busy', progress: 1 }).xPercent)).toBeLessThan(Math.abs(OUT.xPercent / 2));
    expect(restingPose({ phase: 'busy', progress: 1 }).xPercent).not.toBe(0);
    const { xPercent, yPercent, rotation } = restingPose({ phase: 'success', progress: 0.5 });
    expect([xPercent, yPercent, rotation].map(Math.abs)).toEqual([0, 0, 0]);
  });

  it('is described in words', () => {
    expect(describeTable({ mode: 'signin', phase: 'idle' })).toBe('Not signed in on this device');
    expect(describeTable({ mode: 'register', phase: 'busy' })).toBe('Creating your account…');
    expect(describeTable({ mode: 'signin', phase: 'success' })).toBe('In step with the server');
    expect(describeTable({ mode: 'invite', phase: 'idle', title: 'Study group' })).toBe('You haven’t joined yet');
    expect(describeTable({ mode: 'invite', phase: 'idle', title: null })).toBeNull();
  });
});

describe('what is wrong with the form', () => {
  it('names every wrong field, and nothing when it can be sent', () => {
    expect(checkForm('register', { name: ' ', email: 'ana', password: 'short' })).toEqual({
      name: 'Enter your name.',
      email: 'Enter a valid email address.',
      password: 'Use at least 10 characters.',
    });
    expect(checkForm('signin', { name: '', email: 'ana@home.example', password: '' })).toEqual({ password: 'Enter your password.' });
    expect(checkForm('signin', { name: '', email: 'ana@home.example', password: 'short' })).toBeNull();
  });
});

describe('what to say when an attempt fails', () => {
  const server = new ApiError(500, 'internal_error', 'Something went wrong on the server.');

  it('never claims to know whether an account was created when it cannot', () => {
    for (const error of [server, new NetworkError()]) {
      expect(leavesDoubt(error)).toBe(true);
      expect(describeFailure('register', error).message).toContain('we don’t know whether your account was created');
    }
    expect(describeSilence('register')).toContain('we don’t know yet whether your account was created');
    expect(describeFailure('signin', server).message).toBe('Something went wrong on the server. Try again.');
    expect(describeSilence('signin')).not.toContain('created');
  });

  it('passes on what the server said about the form', () => {
    expect(leavesDoubt(new ApiError(409, 'email_taken', 'x'))).toBe(false);
    expect(describeFailure('register', new ApiError(409, 'email_taken', 'x'))).toEqual({ message: 'An account with this email already exists.', taken: true });
    expect(describeFailure('signin', new ApiError(429, 'rate_limited', 'Too many attempts.'))).toEqual({ message: 'Too many attempts.' });
    const invalid = new ApiError(400, 'validation_failed', 'x', { fieldErrors: { email: ['Enter a valid email address.', 'second'] } });
    expect(describeFailure('signin', invalid)).toEqual({ fields: { email: 'Enter a valid email address.' } });
  });
});

describe('where to go after signing in', () => {
  it('is only ever a path on this site', () => {
    expect(safeNext('/w/abc?x=1#y')).toBe('/w/abc?x=1#y');
    for (const bad of [null, '', 'https://evil.example', '//evil.example', '/\\evil.example', '/\t/evil.example', '\\\\evil.example', 'javascript:alert(1)']) {
      expect(safeNext(bad), String(bad)).toBe('/');
    }
  });
});

describe('stage store', () => {
  it('notifies only on change, and a jolt marks the attempt as failed', () => {
    const stage = createAuthStage();
    let calls = 0;
    stage.subscribe(() => (calls += 1));
    stage.set({ progress: 0 });
    expect(calls).toBe(0);
    stage.set({ progress: 0.5 });
    stage.jolt();
    expect(calls).toBe(2);
    expect(stage.get()).toMatchObject({ phase: 'error', jolts: 1, progress: 0.5 });
  });
});
