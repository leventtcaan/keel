package app.keel.wall;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * The wall's numbers (ADR-282; K2: application.yml's keel.wall).
 *
 * @param linesPerRead how many lines one read gives at most (the contract's maxItems)
 * @param hiddenAt     how many different people must hide a line before nobody is shown it
 * @param minPeople    the smallest number of people the wall says a count for
 */
@ConfigurationProperties("keel.wall")
record WallProperties(int linesPerRead, int hiddenAt, int minPeople) {
}
