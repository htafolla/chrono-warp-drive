// mcp/lib/stellarLibraryLoader.ts
// 17 hardcoded sample spectra. Not a Pickles or SDSS catalog.

export interface StellarSpectrum {
  name: string;
  spectralType: string;
  temperature: number;
  wavelengths: number[];
  flux: number[];
  source: string;
}

export class StellarLibraryLoader {
  private library: Map<string, StellarSpectrum> = new Map();

  async loadLibrary(source: 'STELLAR_LIBRARY' | 'PICKLES' | 'SDSS_SAMPLE' = 'STELLAR_LIBRARY', dataPath?: string): Promise<void> {
    if (source !== 'STELLAR_LIBRARY') {
      if (!dataPath) {
        throw new Error(`${source} is not bundled. Pass a dataPath. This module holds 17 hardcoded sample spectra, not a catalog.`)
      }
      throw new Error(`${source} catalog reader is not wired (dataPath: ${dataPath}). This module holds 17 hardcoded sample spectra.`)
    }
    const sampleSpectra: StellarSpectrum[] = [
      // === Main Sequence Stars ===
      {
        name: "Sun (G2V)",
        spectralType: "G2V",
        temperature: 5772,
        wavelengths: [3800, 4000, 4500, 5000, 5500, 6000, 6500, 7000, 8000, 9000],
        flux: [0.85, 0.92, 1.05, 1.12, 1.08, 0.98, 0.85, 0.72, 0.55, 0.42],
        source: "HARDCODED_SAMPLE"
      },
      {
        name: "Sirius (A1V)",
        spectralType: "A1V",
        temperature: 9940,
        wavelengths: [3800, 4000, 4500, 5000, 5500, 6000, 6500, 7000, 8000, 9000],
        flux: [1.45, 1.52, 1.38, 1.22, 1.05, 0.92, 0.78, 0.65, 0.48, 0.35],
        source: "HARDCODED_SAMPLE"
      },
      {
        name: "Vega (A0V)",
        spectralType: "A0V",
        temperature: 9600,
        wavelengths: [3800, 4000, 4500, 5000, 5500, 6000, 6500, 7000, 8000, 9000],
        flux: [1.52, 1.48, 1.32, 1.18, 1.02, 0.88, 0.75, 0.62, 0.45, 0.32],
        source: "HARDCODED_SAMPLE"
      },
      {
        name: "Procyon (F5IV-V)",
        spectralType: "F5IV-V",
        temperature: 6530,
        wavelengths: [3800, 4000, 4500, 5000, 5500, 6000, 6500, 7000, 8000, 9000],
        flux: [1.12, 1.18, 1.22, 1.15, 1.08, 0.98, 0.88, 0.78, 0.62, 0.48],
        source: "HARDCODED_SAMPLE"
      },
      {
        name: "Alpha Centauri A (G2V)",
        spectralType: "G2V",
        temperature: 5790,
        wavelengths: [3800, 4000, 4500, 5000, 5500, 6000, 6500, 7000, 8000, 9000],
        flux: [0.88, 0.95, 1.08, 1.15, 1.10, 1.00, 0.88, 0.75, 0.58, 0.45],
        source: "HARDCODED_SAMPLE"
      },
      {
        name: "Tau Ceti (G8.5V)",
        spectralType: "G8.5V",
        temperature: 5344,
        wavelengths: [3800, 4000, 4500, 5000, 5500, 6000, 6500, 7000, 8000, 9000],
        flux: [0.72, 0.82, 0.98, 1.08, 1.12, 1.05, 0.92, 0.78, 0.58, 0.42],
        source: "HARDCODED_SAMPLE"
      },
      {
        name: "61 Cygni A (K5V)",
        spectralType: "K5V",
        temperature: 4526,
        wavelengths: [3800, 4000, 4500, 5000, 5500, 6000, 6500, 7000, 8000, 9000],
        flux: [0.55, 0.68, 0.88, 1.02, 1.08, 1.05, 0.95, 0.82, 0.65, 0.52],
        source: "HARDCODED_SAMPLE"
      },
      // === Giant & Supergiant Stars ===
      {
        name: "Betelgeuse (M1-2Ia-Iab)",
        spectralType: "M1-2Ia-Iab",
        temperature: 3500,
        wavelengths: [3800, 4000, 4500, 5000, 5500, 6000, 6500, 7000, 8000, 9000],
        flux: [0.25, 0.35, 0.55, 0.78, 0.95, 1.05, 1.12, 1.08, 0.92, 0.75],
        source: "HARDCODED_SAMPLE"
      },
      {
        name: "Arcturus (K1.5III)",
        spectralType: "K1.5III",
        temperature: 4286,
        wavelengths: [3800, 4000, 4500, 5000, 5500, 6000, 6500, 7000, 8000, 9000],
        flux: [0.42, 0.55, 0.78, 0.95, 1.08, 1.12, 1.05, 0.92, 0.72, 0.55],
        source: "HARDCODED_SAMPLE"
      },
      {
        name: "Aldebaran (K5III)",
        spectralType: "K5III",
        temperature: 3910,
        wavelengths: [3800, 4000, 4500, 5000, 5500, 6000, 6500, 7000, 8000, 9000],
        flux: [0.32, 0.45, 0.68, 0.88, 1.02, 1.08, 1.05, 0.95, 0.78, 0.62],
        source: "HARDCODED_SAMPLE"
      },
      {
        name: "Antares (M1.5Iab-Ib)",
        spectralType: "M1.5Iab-Ib",
        temperature: 3570,
        wavelengths: [3800, 4000, 4500, 5000, 5500, 6000, 6500, 7000, 8000, 9000],
        flux: [0.22, 0.32, 0.52, 0.75, 0.92, 1.02, 1.08, 1.05, 0.92, 0.78],
        source: "HARDCODED_SAMPLE"
      },
      // === Hot Stars ===
      {
        name: "Spica (B1III-IV)",
        spectralType: "B1III-IV",
        temperature: 25400,
        wavelengths: [3800, 4000, 4500, 5000, 5500, 6000, 6500, 7000, 8000, 9000],
        flux: [1.65, 1.58, 1.42, 1.25, 1.08, 0.92, 0.78, 0.65, 0.48, 0.35],
        source: "HARDCODED_SAMPLE"
      },
      {
        name: "Rigel (B8Ia)",
        spectralType: "B8Ia",
        temperature: 12100,
        wavelengths: [3800, 4000, 4500, 5000, 5500, 6000, 6500, 7000, 8000, 9000],
        flux: [1.48, 1.42, 1.32, 1.22, 1.12, 1.02, 0.92, 0.82, 0.68, 0.55],
        source: "HARDCODED_SAMPLE"
      },
      {
        name: "Deneb (A2Ia)",
        spectralType: "A2Ia",
        temperature: 8525,
        wavelengths: [3800, 4000, 4500, 5000, 5500, 6000, 6500, 7000, 8000, 9000],
        flux: [1.38, 1.35, 1.28, 1.18, 1.08, 0.98, 0.88, 0.78, 0.65, 0.52],
        source: "HARDCODED_SAMPLE"
      },
      // === Cool Red Dwarfs ===
      {
        name: "Proxima Centauri (M5.5Ve)",
        spectralType: "M5.5Ve",
        temperature: 3042,
        wavelengths: [3800, 4000, 4500, 5000, 5500, 6000, 6500, 7000, 8000, 9000],
        flux: [0.15, 0.22, 0.38, 0.58, 0.78, 0.92, 1.02, 1.08, 1.05, 0.92],
        source: "HARDCODED_SAMPLE"
      },
      {
        name: "Barnard's Star (M4.0V)",
        spectralType: "M4.0V",
        temperature: 3134,
        wavelengths: [3800, 4000, 4500, 5000, 5500, 6000, 6500, 7000, 8000, 9000],
        flux: [0.18, 0.28, 0.48, 0.68, 0.88, 1.02, 1.08, 1.05, 0.92, 0.78],
        source: "HARDCODED_SAMPLE"
      },
      {
        name: "Lalande 21185 (M2V)",
        spectralType: "M2V",
        temperature: 3600,
        wavelengths: [3800, 4000, 4500, 5000, 5500, 6000, 6500, 7000, 8000, 9000],
        flux: [0.28, 0.38, 0.58, 0.78, 0.95, 1.05, 1.08, 1.02, 0.88, 0.72],
        source: "HARDCODED_SAMPLE"
      }
    ];

    sampleSpectra.forEach(spec => {
      this.library.set(spec.name, spec);
    });
  }

  getSpectrum(name: string): StellarSpectrum | undefined {
    // Try exact match first
    const exact = this.library.get(name);
    if (exact) return exact;
    // Fuzzy match: case-insensitive partial match on name
    const lower = name.toLowerCase();
    for (const [key, spec] of this.library) {
      if (key.toLowerCase().includes(lower) || lower.includes(key.toLowerCase().split(' ')[0])) {
        return spec;
      }
    }
    return undefined;
  }

  getAllSpectra(): StellarSpectrum[] {
    return Array.from(this.library.values());
  }

  getRandomSpectrum(): StellarSpectrum {
    const spectra = this.getAllSpectra();
    return spectra[Math.floor(Math.random() * spectra.length)];
  }

  searchBySpectralType(type: string): StellarSpectrum[] {
    return this.getAllSpectra().filter(s => 
      s.spectralType.toLowerCase().includes(type.toLowerCase())
    );
  }
}

// Singleton instance
export const stellarLibrary = new StellarLibraryLoader();