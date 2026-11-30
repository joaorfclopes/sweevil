import { fireEvent, render, screen } from '@testing-library/react';
import { Link, MemoryRouter, useLocation } from 'react-router-dom';
import { afterEach, describe, expect, it } from 'vitest';
import useCanonical from '../hooks/useCanonical.js';

function CanonicalPage() {
  const { pathname } = useLocation();
  useCanonical(pathname);
  return <Link to="/privacy-policy?source=shop#top">Privacy policy</Link>;
}

afterEach(() => {
  document.head.querySelectorAll('link[rel="canonical"]').forEach((link) => link.remove());
});

describe('useCanonical', () => {
  it('creates one canonical link without query parameters or hash and updates it on navigation', () => {
    render(
      <MemoryRouter initialEntries={['/shop?x=1#y']}>
        <CanonicalPage />
      </MemoryRouter>
    );

    const canonical = document.head.querySelector('link[rel="canonical"]');
    expect(canonical).toHaveAttribute('href', `${window.location.origin}/shop`);
    expect(document.head.querySelectorAll('link[rel="canonical"]')).toHaveLength(1);

    fireEvent.click(screen.getByRole('link', { name: 'Privacy policy' }));

    expect(canonical).toHaveAttribute('href', `${window.location.origin}/privacy-policy`);
    expect(document.head.querySelector('link[rel="canonical"]')).toBe(canonical);
    expect(document.head.querySelectorAll('link[rel="canonical"]')).toHaveLength(1);
  });

  it('reuses an existing canonical link', () => {
    const canonical = document.createElement('link');
    canonical.rel = 'canonical';
    canonical.href = `${window.location.origin}/old`;
    document.head.appendChild(canonical);

    render(
      <MemoryRouter initialEntries={['/shop?x=1#y']}>
        <CanonicalPage />
      </MemoryRouter>
    );

    expect(canonical).toHaveAttribute('href', `${window.location.origin}/shop`);
    expect(document.head.querySelector('link[rel="canonical"]')).toBe(canonical);
    expect(document.head.querySelectorAll('link[rel="canonical"]')).toHaveLength(1);
  });
});
