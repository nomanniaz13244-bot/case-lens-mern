import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Menu, X } from 'lucide-react';
import BrandMark from './BrandMark';

export default function LandingNavbar() {
  const [isMenuOpen, setIsMenuOpen] = useState(false);

  const handleMenuOpen = () => setIsMenuOpen(true);
  const handleMenuClose = () => setIsMenuOpen(false);

  const navLinks = [
    { name: 'Home', id: 'home' },
    { name: 'Features', id: 'features' },
    { name: 'How It Works', id: 'how-it-works' },
    { name: 'Contact', id: 'contact' },
  ];

  return (
    <nav
      className="fixed top-0 left-0 right-0 z-50 transition-all duration-300 bg-white/80 backdrop-blur-md border-b border-gray-200 h-20 pt-4"
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between h-full">
          {/* Left: Logo & Tagline */}
          <div className="flex items-center gap-3">
            <Link
              to="/"
              className="flex items-center gap-2"
            >
              <BrandMark />
              <span>
                <span className="block text-xl font-bold text-black">Case Lens AI</span>
                <span className="block font-mono text-[10px] uppercase tracking-[0.18em] text-gray-600">Legal Intelligence</span>
              </span>
            </Link>
          </div>

          {/* Center: Nav Links (desktop only) */}
          <div className="hidden md:flex items-center gap-8 text-sm font-medium text-gray-700">
            <a href="#home" className="hover:text-black transition-colors">Home</a>
            <a href="#features" className="hover:text-black transition-colors">Features</a>
            <a href="#how-it-works" className="hover:text-black transition-colors">How It Works</a>
            <a href="#contact" className="hover:text-black transition-colors">Contact</a>
          </div>

          {/* Right: CTA Buttons */}
          <div className="flex items-center gap-3">
            <Link
              to="/login"
              className="text-black underline underline-offset-4 hover:text-black transition-colors"
            >
              Login
            </Link>
            <Link
              to="/register"
              className="bg-black text-white px-5 py-2.5 rounded-xl font-semibold text-sm transition-all hover:bg-gray-900"
            >
              Get Started
            </Link>
          </div>
        </div>

        {/* Mobile Hamburger Menu */}
        <button
          onClick={handleMenuOpen}
          className="md:hidden flex items-center justify-center p-2"
          aria-label="Open menu"
        >
          <Menu
            className="h-6 w-6 text-black"
            aria-hidden="true"
          />
        </button>
        <button
          onClick={handleMenuClose}
          className="md:hidden hidden fixed top-20 left-0 right-0 z-40 bg-white/90 backdrop-blur-md border-t border-gray-200 p-6 flex flex-col gap-4"
          aria-label="Close menu"
        >
          <X className="h-6 w-6 text-black absolute right-4 top-4" aria-hidden="true" />
          <div className="flex flex-col gap-2">
            {navLinks.map((link) => (
              <Link
                key={link.name}
                to={`#${link.id}`}
                className="text-black text-lg font-medium hover:text-black transition-colors underline underline-offset-4"
                style={{ textDecoration: 'none' }}
              >
                {link.name}
              </Link>
            ))}
            <div className="mt-4 pt-4 border-t border-gray-200">
              <Link
                to="/login"
                className="text-black text-sm font-medium underline underline-offset-4 hover:text-black"
              >
                Login
              </Link>
              <Link
                to="/register"
                className="mt-2 text-black text-sm font-medium underline underline-offset-4 bg-black text-white px-4 py-2 rounded-xl hover:bg-gray-900"
              >
                Get Started
              </Link>
            </div>
          </div>
        </button>
      </div>
    </nav>
  );
}