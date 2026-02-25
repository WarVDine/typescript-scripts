import { waitForSeconds } from "../utilities/waitForSeconds";

const rectangle_growing_left = ["▉", "▊", "▋", "▌", "▍", "▎", "▏", "▎", "▍", "▌", "▋", "▊", "▉"];
const grow_b = ["_", "o", "O", "*"];
const grow_c = [".", "o", "O", "@", "*", " "];

const playSpinner = async (numberOfSpins: number, spinnerArray: string[]) => {
    for (let i = 0; i < numberOfSpins; i++) {
        for (const spinnerCharacter of spinnerArray) {
            process.stdout.write(`\r${spinnerCharacter}`);
            await waitForSeconds(0.1);
        }
    }
};

(async function main() {
    if (require.main !== module) {
        return;
    }

    console.log("Flipping the coin...");
    await playSpinner(3, grow_c);
    console.log("\nThe coin has been flipped!");
})();
