import { signal } from '@angular/core';
import { ListPagination } from './list-pagination';

describe('Filtered list pagination', () => {
  it('keeps global ordering and resets an out-of-range page after a filter change', () => {
    const rows = signal(Array.from({ length: 401 }, (_, index) => 401 - index));
    const pager = new ListPagination(rows);
    expect(pager.count()).toBe(3);
    expect(pager.items()).toEqual(rows().slice(0, 200));
    pager.page.set(2);
    expect(pager.items()).toEqual(rows().slice(200, 400));
    pager.page.set(3);
    expect(pager.items()).toEqual([1]);
    rows.set(rows().filter(id => id % 2 === 0));
    expect(pager.page()).toBe(1);
    expect(pager.items()).toEqual(rows());
    rows.set([]);
    expect(pager.items()).toEqual([]);
  });
});
