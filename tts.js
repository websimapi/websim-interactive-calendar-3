// tts.js - Text-to-Speech Module

let synth = null;
let isSpeaking = false;
let voiceStatusElement = null; // To display errors if needed

/**
 * Initializes the SpeechSynthesis API.
 * Stores the voiceStatusElement for displaying potential errors.
 * @param {HTMLElement} statusElement - The element to display status/errors.
 */
export function initializeTTS(statusElement) {
    if ('speechSynthesis' in window) {
        synth = window.speechSynthesis;
        voiceStatusElement = statusElement;
        console.log("Speech Synthesis initialized.");
         // Clear any initial pending utterances from previous page loads
        synth.cancel();
         // Optional: Warm up the synth engine on some browsers/platforms
         const warmUpUtterance = new SpeechSynthesisUtterance('');
         warmUpUtterance.volume = 0;
         synth.speak(warmUpUtterance);

    } else {
        console.warn("Speech Synthesis not supported in this browser.");
        synth = null;
        if (statusElement) {
            statusElement.textContent = "Speech synthesis not supported.";
        }
    }
}

/**
 * Speaks the given text using SpeechSynthesis.
 * @param {string} text - The text to speak.
 * @param {boolean} [gentle=false] - If true, don't interrupt ongoing speech.
 */
export function speak(text, gentle = false) {
    if (!synth || isSpeaking) {
        console.log(`Speech blocked: synth=${!!synth}, isSpeaking=${isSpeaking}`);
        return; // Don't speak if disabled or already speaking
    }

     if (synth.speaking && !gentle) {
        console.log("Cancelling previous speech for new utterance.");
        synth.cancel(); // Stop previous utterance if not gentle
     }

     // Check again after potential cancel, might still be busy briefly
     if (synth.speaking) {
         console.log("Synth still speaking after cancel, queuing utterance is not reliable, skipping.");
         // Alternative: queue it using setTimeout, but can lead to overlaps
         return;
     }


    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'en-US';
    utterance.rate = 0.95; // Slightly slower for clarity
    utterance.pitch = 1.0;
    utterance.volume = 1.0; // Ensure volume is max

    isSpeaking = true;
    utterance.onend = () => {
        isSpeaking = false;
        console.log("Speech finished.");
    };
    utterance.onerror = (event) => {
        isSpeaking = false;
        console.error("SpeechSynthesis Error:", event.error);
        // Provide feedback to user if needed
        if (event.error !== 'interrupted' && event.error !== 'canceled') {
             if (voiceStatusElement) {
                 voiceStatusElement.textContent = `Speech error: ${event.error}`;
             }
        }
    };
    utterance.onstart = () => {
         console.log("Speech started for:", text);
    };


    console.log("Attempting to speak:", text);
    try {
        // Short delay can sometimes help avoid race conditions or abrupt cancels cutting off sound
        setTimeout(() => {
            if (!synth.speaking) { // Check one last time before speaking
                 synth.speak(utterance);
            } else if (gentle) {
                 console.log("Synth became busy before gentle utterance could start, skipping.");
                 isSpeaking = false; // Reset flag as we didn't speak
            } else {
                 console.warn("Synth busy even after explicit cancel, potential issue.");
                 isSpeaking = false; // Reset flag
            }
        }, 50); // 50ms delay, adjust if needed

    } catch (e) {
        isSpeaking = false;
        console.error("Error calling synth.speak:", e);
         if (voiceStatusElement) {
             voiceStatusElement.textContent = "Speech error.";
         }
    }
}

/**
 * Cancels any ongoing or pending speech.
 */
export function cancelSpeech() {
    if (synth && synth.speaking) {
        console.log("Cancelling speech via cancelSpeech().");
        synth.cancel();
        isSpeaking = false; // Reset flag immediately on cancel
    }
}


/**
 * Gets the day number with its correct ordinal suffix (e.g., 1st, 2nd, 3rd, 4th).
 * @param {number} d - The day of the month (1-31).
 * @returns {string} The day with its ordinal suffix.
 */
export function getDayWithOrdinal(d) {
    if (d > 3 && d < 21) return d + 'th';
    switch (d % 10) {
        case 1: return d + "st";
        case 2: return d + "nd";
        case 3: return d + "rd";
        default: return d + "th";
    }
}

/**
 * Updates the disabled state and title of the speak button.
 * @param {HTMLButtonElement} button - The button element to update.
 * @param {Date | null} selectedDate - The currently selected date, or null.
 */
export function updateSpeakButtonState(button, selectedDate) {
    if (!button) return;
    const isDisabled = !selectedDate || !synth;
    button.disabled = isDisabled;
     if (!synth) {
         button.title = "Speech Synthesis not supported";
     } else {
          button.title = selectedDate ? "Speak the selected date" : "Select a date first";
     }
}