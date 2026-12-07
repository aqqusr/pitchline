import type { Metadata } from "next";
import Link from "next/link";
import { LegalDocument } from "@/components/legal-document";

export const metadata: Metadata = {
  title: "License — Pitchline",
  description: "MIT license for Pitchline source, the license for generated CAD files, and third-party notices.",
};

export default function LicensePage() {
  return (
    <LegalDocument kicker="Effective 7 December 2026" title="License">
      <p>
        Pitchline is the timing-belt, gear, and calculator service at this site, together with its source code. This
        page is the license for that software, for the files the service builds for you, and for the third-party
        components it uses. Use of the running website is also covered by the <Link href="/terms">Terms</Link>. If the
        Terms and this license both speak to the same website use, the Terms control that use. The MIT license below
        controls the source code.
      </p>

      <h2>1. Pitchline source code</h2>
      <p>
        The Pitchline source code and its documentation are released under the MIT License. Copyright © 2026 Pitchline.
      </p>
      <pre className="overflow-x-auto border border-line bg-surface p-4 font-mono text-[12px] leading-relaxed text-primary whitespace-pre-wrap">
        {`MIT License

Copyright (c) 2026 Pitchline

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.`}
      </pre>
      <p>
        That grant covers the application source. It does not cover the names and marks listed in section 4, and it
        does not replace the license of a third-party component listed in section 5.
      </p>

      <h2>2. Files the service generates</h2>
      <p>
        When the service builds a model or a calculator result from the numbers you enter, you may use that output.
        Subject to the Terms, Pitchline grants you a perpetual, worldwide, non-exclusive, royalty-free license to
        use, reproduce, modify, manufacture, display, and distribute the STEP, STL, DXF, and other files created for
        you in that session. You may put them on a robot, in a part, or in a competition entry. You may change them
        in another CAD program.
      </p>
      <p>This output license does not give you any extra right in the Pitchline software itself. It also does not mean:</p>
      <ul>
        <li>that the geometry is certified, inspected, or fit for a particular load;</li>
        <li>that a generated shape is an official Gates, REV, AndyMark, goBILDA, or FIRST part;</li>
        <li>that Pitchline will keep a copy of the file after the download is sent.</li>
      </ul>
      <p>
        You are responsible for checking clearance, tooth fit, strength, and safety before the part is printed,
        machined, or put under load. A downloaded solid is a starting model.
      </p>

      <h2>3. What you keep</h2>
      <p>
        You keep whatever rights you already have in the numbers, names, and other inputs you type. You give Pitchline
        a limited permission to use those inputs only to calculate the result and build the file you asked for, and
        to show that result in your browser. Pitchline does not claim ownership of your inputs.
      </p>

      <h2>4. Names that are not licensed</h2>
      <p>
        The MIT license and the output license do not grant any right to use these names as your own trademark:
        Pitchline, or the product and organization names the calculators refer to, including GT2, HTD, Gates, REV,
        ION, DUO, FIRST, FTC, and FRC. Pitchline is not those organizations. A model sized for a published pitch is
        not an official part from the owner of that standard.
      </p>

      <h2>5. Third-party software</h2>
      <p>
        CAD export uses OpenCASCADE through the opencascade.js package. OpenCASCADE and opencascade.js are licensed
        under the GNU Lesser General Public License version 2.1 (LGPL-2.1). That license, not the MIT license, governs
        those components. Their source is available from the OpenCASCADE and opencascade.js projects. Linking those
        libraries does not relicense them, and it does not relicense your generated STEP or STL files as LGPL works.
      </p>
      <p>
        The rest of the dependency tree keeps the license recorded for each package in package-lock.json. Many of
        those packages are MIT. None of those notices is removed by the Pitchline MIT grant.
      </p>

      <h2>6. Patent and trademark</h2>
      <p>
        The MIT license is a copyright license. It is not a promise that using a generated gear, belt, pulley, chain,
        or fit is free of someone else’s patent. You are responsible for the manufacturing process and the use of the
        part.
      </p>

      <h2>7. Warranty and liability</h2>
      <p>
        The warranty disclaimer and the limit of liability in the MIT text apply to the source code. For the website
        and for generated files, the disclaimer and the limit of liability in the Terms apply as well. The service is
        provided as is.
      </p>

      <h2>8. How to keep the notice</h2>
      <p>
        If you distribute a copy or a substantial part of the Pitchline source, keep the copyright line and the MIT
        permission notice with it. If you distribute a binary that includes opencascade.js, comply with LGPL-2.1 for
        that library. You do not have to ship this license with a pulley or a gear you manufactured from a generated
        file.
      </p>
    </LegalDocument>
  );
}
