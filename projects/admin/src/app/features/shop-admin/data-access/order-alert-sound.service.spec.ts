import { TestBed } from '@angular/core/testing';
import { OrderAlertSoundService } from './order-alert-sound.service';

class FakeAudioContext {
  static instances: FakeAudioContext[] = [];
  static initialState: AudioContextState = 'running';
  readonly currentTime = 0;
  readonly destination = {};
  readonly frequencies: number[] = [];
  state: AudioContextState = FakeAudioContext.initialState;
  readonly resume = vi.fn(() => Promise.resolve());

  constructor() {
    FakeAudioContext.instances.push(this);
  }

  createOscillator() {
    const frequencies = this.frequencies;
    const oscillator = {
      frequency: {
        set value(frequency: number) {
          frequencies.push(frequency);
        },
      },
      connect: (node: unknown) => node,
      start: vi.fn(),
      stop: vi.fn(),
    };
    return oscillator;
  }

  createGain() {
    return {
      gain: { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() },
      connect: (node: unknown) => node,
    };
  }
}

beforeEach(() => {
  FakeAudioContext.instances = [];
  FakeAudioContext.initialState = 'running';
  vi.stubGlobal('AudioContext', FakeAudioContext);
});
afterEach(() => {
  vi.unstubAllGlobals();
});

function service(): OrderAlertSoundService {
  return TestBed.inject(OrderAlertSoundService);
}

function played(): number[] {
  return FakeAudioContext.instances.flatMap((context) => context.frequencies);
}

it('stays silent until a user turns it on', () => {
  const sound = service();
  sound.beep('new');
  expect(sound.enabled()).toBe(false);
  expect(FakeAudioContext.instances).toHaveLength(0);
});

it('enable plays a test tone and later beeps use distinct patterns', () => {
  const sound = service();
  sound.enable();
  expect(sound.enabled()).toBe(true);
  expect(played()).toEqual([660, 880]);
  sound.beep('abandoned');
  expect(played().slice(2)).toEqual([988, 988, 988]);
  expect(FakeAudioContext.instances).toHaveLength(1);
});

it('disable stops further sounds', () => {
  const sound = service();
  sound.enable();
  sound.disable();
  sound.beep('new');
  expect(sound.enabled()).toBe(false);
  expect(played()).toEqual([660, 880]);
});

it('does not play while the browser keeps the context suspended, and asks it to resume', () => {
  FakeAudioContext.initialState = 'suspended';
  const sound = service();
  sound.enable();
  sound.beep('new');
  expect(played()).toEqual([]);
  expect(FakeAudioContext.instances[0]?.resume).toHaveBeenCalled();
});

it('stays off when the browser has no Web Audio', () => {
  vi.stubGlobal('AudioContext', undefined);
  const sound = service();
  sound.enable();
  expect(sound.enabled()).toBe(false);
});

it('stays off when creating the audio context throws', () => {
  vi.stubGlobal(
    'AudioContext',
    vi.fn(() => {
      throw new Error('blocked');
    }),
  );
  const sound = service();
  sound.enable();
  expect(sound.enabled()).toBe(false);
});
