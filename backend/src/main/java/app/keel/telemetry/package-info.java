/**
 * What the app counts, the JavaScript errors it catches and the feedback a person writes (K-1430, ADR-230): first party,
 * on our own server, kept with the account and deleted with it. No health value and no free text in an event (V3).
 * Module map and allowed dependencies: plan/kararlar/ADR-015-modul-haritasi.md, ADR-230.
 */
@ApplicationModule(allowedDependencies = {})
package app.keel.telemetry;

import org.springframework.modulith.ApplicationModule;
