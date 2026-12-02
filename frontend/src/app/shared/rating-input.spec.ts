import { TestBed } from '@angular/core/testing';
import { RatingInput } from './rating-input';

describe('RatingInput', () => {
  function setup(value: number | null) {
    const fixture = TestBed.createComponent(RatingInput);
    fixture.componentRef.setInput('value', value);
    fixture.detectChanges();
    const emitted: (number | null)[] = [];
    fixture.componentInstance.changed.subscribe((v) => emitted.push(v));
    const buttons = fixture.nativeElement.querySelectorAll(
      'button',
    ) as NodeListOf<HTMLButtonElement>;
    return { buttons, emitted };
  }

  it('renders five levels and marks the current one as checked', () => {
    const { buttons } = setup(3);
    expect(buttons.length).toBe(5);
    expect(buttons[2].getAttribute('aria-checked')).toBe('true');
    expect(buttons[3].getAttribute('aria-checked')).toBe('false');
  });

  it('emits the clicked level', () => {
    const { buttons, emitted } = setup(null);
    buttons[3].click();
    expect(emitted).toEqual([4]);
  });

  it('clears the rating when the current level is clicked again', () => {
    const { buttons, emitted } = setup(2);
    buttons[1].click();
    expect(emitted).toEqual([null]);
  });
});
