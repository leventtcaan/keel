/**
 * The wall (K-1550, ADR-282): one line a person leaves for whoever rests next, a nod back, and hiding a line. A line is a
 * pattern and a word from a closed list, never typed text; nothing of a workout, a body or a plan is in it.
 * Module map and allowed dependencies: plan/kararlar/ADR-015-modul-haritasi.md, ADR-282.
 */
@ApplicationModule(allowedDependencies = {})
package app.keel.wall;

import org.springframework.modulith.ApplicationModule;
