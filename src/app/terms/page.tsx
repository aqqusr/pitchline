import type { Metadata } from "next";
import Link from "next/link";
import { LegalDocument } from "@/components/legal-document";

export const metadata: Metadata = {
  title: "Terms — Pitchline",
  description: "Terms and conditions for using Pitchline calculators and CAD downloads.",
};

export default function TermsPage() {
  return (
    <LegalDocument kicker="Effective 7 December 2026" title="Terms and conditions">
      <p>
        These terms are the agreement between you and the operator of Pitchline for use of this website, its
        calculators, its 3D generators, and the files they produce. By opening the site, running a calculation, or
        downloading a file, you agree to these terms and to the <Link href="/license">License</Link>. If you do not
        agree, do not use the site.
      </p>

      <h2>1. The service</h2>
      <p>Pitchline lets you:</p>
      <ul>
        <li>size GT2 and HTD timing-belt drives and download pulley and belt solids;</li>
        <li>generate spur, internal, helical, double-helical, rack, bevel, worm, worm-wheel, and sprocket models;</li>
        <li>run the gear, belt, chain, fit, motion, and electronics calculators.</li>
      </ul>
      <p>
        The service does not create an account, does not ask for a password, and does not keep a library of your
        models after the response is sent. A download is generated for that request.
      </p>

      <h2>2. Who may use it</h2>
      <p>
        You may use Pitchline if you are able to form a binding agreement. If you use it for a team, a school, or a
        company, you confirm that you are allowed to bind that organization, and “you” includes that organization.
      </p>
      <p>
        Pitchline is a design aid for education, competition robotics, and general mechanical design. It is not a
        certified engineering service, not a substitute for a qualified engineer, and not affiliated with FIRST, FTC,
        FRC, Gates, REV Robotics, or any belt, chain, or gear manufacturer.
      </p>

      <h2>3. License to use the site</h2>
      <p>
        Pitchline grants you a personal, non-exclusive, revocable license to use the website in a browser for its
        stated purpose. The source-code license and the license for files you download are set out on the License
        page. These terms limit how you may use the running site even where the source code is separately licensed.
      </p>
      <p>You may not:</p>
      <ul>
        <li>sell, rent, or operate a competing hosted service that is this site with the name removed;</li>
        <li>scrape, mirror, or overload the site, or bypass a technical limit;</li>
        <li>probe, scan, or attack the site, or interfere with another person’s use;</li>
        <li>upload or enter data you are not allowed to use;</li>
        <li>use the site to design a weapon, to commit a crime, or to infringe someone else’s right;</li>
        <li>remove, hide, or falsify a copyright, license, or safety notice that the site displays.</li>
      </ul>
      <p>
        Copying the source under the MIT license, from the repository that publishes it, is not a breach of the
        bullet about a competing service. Hosting an unmodified public copy and presenting it as the original
        Pitchline site is.
      </p>

      <h2>4. Your inputs</h2>
      <p>
        You choose the module, tooth counts, diameters, and other numbers. You are responsible for those inputs and
        for having the right to use them. Pitchline uses them only to compute the result and to build the file you
        request, and to show that result to you.
      </p>
      <p>
        Do not submit personal data, secrets, or confidential drawings. The fields are dimensions and settings. The
        application is not a place to store private information.
      </p>

      <h2>5. Generated models</h2>
      <p>
        The License page grants you the right to use, change, make, and share the STEP, STL, DXF, and similar files
        the service builds from your inputs. That grant is part of these terms.
      </p>
      <p>You understand and agree that:</p>
      <ul>
        <li>a model is a geometric starting point, not a finished, inspected, or load-rated part;</li>
        <li>tooth profiles, bevel gears, worms, worm wheels, sprockets, V-belts, and fits follow published formulas and stated assumptions, and a real catalog part may differ;</li>
        <li>center distance, belt length, chain length, and tolerance numbers are calculations, and rounding, backlash, stretch, and manufacturing error are yours to allow for;</li>
        <li>a bore, flange, hub, or face width that looks valid on screen can still be too thin, too sharp, or impossible to machine;</li>
        <li>you will check fit, strength, and safety before the part is printed, cut, or driven.</li>
      </ul>
      <p>
        Pitchline does not manufacture parts and does not supervise your machine, your printer, or your robot.
      </p>

      <h2>6. Calculators</h2>
      <p>
        Calculator results, including gear ratio, center distance, chain links, ISO fit deviations, steps per
        millimetre, and LED resistor values, are mathematical outputs from the inputs and the formulas described in
        the interface. They are not a measurement of your hardware. An ISO fit result is a calculated tolerance
        class, not a guarantee that a purchased shaft or hole was made to that class.
      </p>

      <h2>7. No professional advice</h2>
      <p>
        Nothing on the site is mechanical, structural, electrical, manufacturing, or legal advice. Belt speed, torque,
        fit class, and resistor power are figures for you to review. For a part that can hurt a person if it fails,
        get a qualified review before you rely on it.
      </p>

      <h2>8. Safety</h2>
      <p>
        Moving belts, gears, chains, and worms can catch hair, clothing, and fingers. Printed plastic can fail.
        You are responsible for guards, ratings, and safe operation. Pitchline is not liable for an injury or a
        damaged machine that comes from making or using a generated part.
      </p>

      <h2>9. Intellectual property</h2>
      <p>
        Pitchline and its layout, copy, and original code are protected by copyright and, where applicable, by the
        MIT license. Third-party libraries stay under their own licenses, including LGPL-2.1 for OpenCASCADE and
        opencascade.js. Standards, trade dress, and product names of other companies remain theirs.
      </p>
      <p>
        Feedback you send about the site may be used to change the service, without any duty to pay you or to keep
        that feedback confidential.
      </p>

      <h2>10. Availability</h2>
      <p>
        The site is provided as available. A calculation or an export can fail, time out, or return a mesh that does
        not open in your CAD program. The first CAD export in a process loads a large geometry kernel and can be
        slow. Pitchline may change, suspend, or remove a generator, a calculator, a formula, or the whole site
        without notice.
      </p>
      <p>
        Files you have already downloaded stay under the output license. Pitchline does not promise to regenerate an
        old file after a formula changes.
      </p>

      <h2>11. Acceptable use and enforcement</h2>
      <p>
        Pitchline may refuse, throttle, or block a request that appears to attack the service, to overload it, or to
        break these terms. That does not create a duty to monitor users.
      </p>

      <h2>12. Disclaimer of warranties</h2>
      <p>
        The site, the calculators, and the generated files are provided “as is” and “as available”. To the fullest
        extent allowed by law, Pitchline disclaims every warranty, express, implied, or statutory, including
        merchantability, fitness for a particular purpose, title, non-infringement, accuracy, and quiet enjoyment.
        Pitchline does not warrant that a result is complete, that a solid is manifold in every kernel, that a fit
        will assemble, or that a part will survive a match, a load, or a printer.
      </p>

      <h2>13. Limitation of liability</h2>
      <p>
        To the fullest extent allowed by law, Pitchline and its authors will not be liable for any indirect,
        incidental, special, consequential, exemplary, or punitive damage, or for lost profits, lost data, lost
        competition ranking, replacement parts, machine time, or personal injury, arising out of or related to the
        site or a generated file, whether the claim is in contract, tort, or any other theory, and whether or not
        Pitchline was told the damage was possible.
      </p>
      <p>
        To the fullest extent allowed by law, Pitchline’s total liability for all claims related to the site is
        limited to fifty United States dollars (USD 50), or to the amount you paid Pitchline for the service in the
        three months before the claim, whichever is greater. The service is offered without a fee, so that cap will
        usually be fifty dollars.
      </p>
      <p>
        Some places do not allow a limit on implied warranties or on certain damages. In those places, the limits
        apply only as far as the law allows. Nothing in these terms limits liability for conduct that the law does
        not allow to be limited, including fraud and, where a statute forbids it, death or personal injury caused by
        negligence.
      </p>

      <h2>14. Indemnity</h2>
      <p>
        If someone claims against Pitchline because of your inputs, your manufactured part, your use of a generated
        file, or your breach of these terms, you will indemnify Pitchline and its authors against the claim, the
        damages, and the reasonable cost of defense, to the extent the claim arose from your conduct. This does not
        require you to indemnify Pitchline for Pitchline’s own fraud.
      </p>

      <h2>15. Export</h2>
      <p>
        You are responsible for complying with sanctions and export laws that apply to you. You will not use the site
        if a law that applies to you forbids that use.
      </p>

      <h2>16. Ending the agreement</h2>
      <p>
        You may stop using the site at any time. Pitchline may stop providing the site at any time. Sections that by
        their nature should survive do survive, including the output license for files already delivered, the
        warranty disclaimer, the limit of liability, indemnity, and this survival sentence.
      </p>

      <h2>17. Changes</h2>
      <p>
        Pitchline may update these terms or the License. The page will show a new effective date. If you keep using
        the site after that date, the new terms apply to later use. A file generated before the change keeps the
        output license as it stood when you downloaded it.
      </p>

      <h2>18. Law and disputes</h2>
      <p>
        These terms are governed by the laws of the place where the operator of this Pitchline site resides, without
        regard to conflict-of-law rules. Courts in that place have exclusive jurisdiction, except that Pitchline may
        seek an injunction in any court against misuse of the software or the name. If you are a consumer, a
        mandatory right you have in your home country is not taken away.
      </p>
      <p>
        If a court holds one provision unenforceable, the rest stays in force. A failure to enforce a provision is
        not a waiver. These terms, together with the License, are the whole agreement for the website. They replace
        earlier statements about the same subject.
      </p>

      <h2>19. Contact</h2>
      <p>
        Questions about these terms can be sent to the operator of the Pitchline site you are using. There is no
        account desk and no support contract. A question does not, by itself, create a duty to change a model or to
        keep the service online.
      </p>
    </LegalDocument>
  );
}
