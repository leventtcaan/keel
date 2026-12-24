package app.keel.wall;

import java.time.Duration;
import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * The wall's numbers (ADR-282, ADR-284; K2: application.yml's keel.wall).
 *
 * @param linesPerRead how many lines one read gives at most (the contract's maxItems)
 * @param hiddenAt     how many different people must hide a line before nobody is shown it
 * @param minPeople    the smallest number of people the wall says a count for, and the floor ranks lines among
 * @param floorItems   how many lines and notes the floor lists at most (the contract's maxItems)
 * @param weekLines    how many of the week's most nodded at stand above them
 * @param weekMinNods  how many people must have nodded at one this week for it to stand there
 * @param noteKeep     how long a finish note is shown and kept
 */
@ConfigurationProperties("keel.wall")
record WallProperties(int linesPerRead, int hiddenAt, int minPeople, int floorItems, int weekLines, int weekMinNods, Duration noteKeep) {
}
