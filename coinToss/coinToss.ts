/*
\x1b[<n>A     — Move cursor up <n> lines.
\x1b[<n>B     — Move cursor down <n> lines.
\x1b[<n>C     — Move cursor right <n> positions.
\x1b[<n>D     — Move cursor left <n> positions.
\x1b[<n>;<m>H — Move cursor to row <n>, column <m>.

\r returns the cursor to the beginning of the line without advancing to the next line.
*/

import { createInterface } from "readline/promises";
import { waitForSeconds } from "../utilities/waitForSeconds";

const coinTossCharacters = [
    "\r_",
    "\r_",
    "\r_",
    "\r_",
    "\r_",
    "\r_",
    "\ro",
    "\rO",
    "\rᵒ",
    "\r \x1b[1A\r_",
    "\ro",
    "\rO",
    "\rᵒ",
    "\r \x1b[1A\r_",
    "\ro",
    "\rO",
    "\rᵒ",
    "\rᵒ",
    "\r‾",
    "\r‾",
    "\r‾",
    "\rᵒ",
    "\rᵒ",
    "\rO",
    "\ro",
    "\r_",
    "\r \x1b[1B\rᵒ",
    "\rO",
    "\ro",
    "\r_",
    "\r \x1b[1B\rᵒ",
    "\rO",
    "\ro",
    "\r_",
    "\r_",
    "\r_",
    "\r_",
    "\r_",
    "\r_",
];

(async function main() {
    if (require.main !== module) {
        return;
    }
    // Create readline interface for user input
    // This will be closed at the end of the script
    const readline = createInterface({ input: process.stdin, output: process.stdout });
    process.stdout.write("\x1b[?25l"); // Hide the cursor

    // Intro
    process.stdout.write("Flipping the coin");
    for (let i = 0; i < 3; i++) {
        await waitForSeconds(0.3);
        process.stdout.write(" .");
    }
    await waitForSeconds(0.7);
    // Creating the space for the coin flip
    process.stdout.write("\n\n\n\n\n\n\n\n");

    // Loop to allow for multiple coin flips
    let shouldLoop = true;
    let loopCount = 0;

    while (shouldLoop) {
        loopCount++;

        // Reset the cursor to the top of the coin flip and clear the previous flip's output
        process.stdout.write(
            `\x1b[7A\rCoin flip #${loopCount}:` +
                "\x1b[1B\r                " +
                "\x1b[1B\r                " +
                "\x1b[1B\r                " +
                "\x1b[1B\r                          " +
                "\x1b[1B\r                                " +
                "\x1b[1B\r                                ",
        );

        // Move the cursor up two lines bc that's where the user text will appear at the end
        process.stdout.write("\x1b[3A\r");
        //Flipping the coin
        for (const character of coinTossCharacters) {
            process.stdout.write(character);
            await waitForSeconds(0.02);
        }

        // Coin reveals itself
        await waitForSeconds(0.3);
        process.stdout.write("\ro");
        await waitForSeconds(0.1);
        process.stdout.write("\rO");
        await waitForSeconds(0.1);
        Math.random() < 0.5 ? process.stdout.write("\r@ - Heads!\n") : process.stdout.write("\r0 - Tails!\n");
        await waitForSeconds(0.5);

        // create terminal question to flip again
        // this sets the shouldLoop variable which can pull us out of the while loop
        process.stdout.write("\x1b[?25h"); // Show the cursor
        const answer = await readline.question("\rFlip again? Press ENTER !\n\r(Type anything + ENTER to quit.)\n");
        shouldLoop = answer.match(/^\s*$/) ? true : false;
        process.stdout.write("\x1b[?25l"); // Hide the cursor again for the next flip
    }

    readline.write("Thanks for playing! Goodbye!\n");
    readline.write("\x1b[?25h"); // Show the cursor before exiting
    readline.close();
})();
