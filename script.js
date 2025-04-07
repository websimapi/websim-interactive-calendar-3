const monthYearElement = document.getElementById('month-year');
const calendarBody = document.getElementById('calendar-body');
const prevMonthButton = document.getElementById('prev-month');
const nextMonthButton = document.getElementById('next-month');
const selectedDateInfo = document.getElementById('selected-date-info');
const speakDateButton = document.getElementById('speak-date');
const voiceCommandButton = document.getElementById('voice-command');
const voiceStatus = document.getElementById('voice-status');

let currentDate = new Date();
let selectedDate = null;
let recognition = null; // SpeechRecognition instance
let synth = window.speechSynthesis; // SpeechSynthesis instance
let isSpeaking = false; // Flag to prevent overlaps

// --- Core Calendar Logic ---

function renderCalendar(date) {
    calendarBody.innerHTML = ''; // Clear previous days
    const year = date.getFullYear();
    const month = date.getMonth(); // 0-indexed

    const monthName = date.toLocaleString('default', { month: 'long' });
    monthYearElement.textContent = `${monthName} ${year}`;
    monthYearElement.setAttribute('aria-live', 'polite'); // Announce month changes

    const firstDayOfMonth = new Date(year, month, 1).getDay(); // 0 = Sunday
    const daysInMonth = new Date(year, month + 1, 0).getDate();

    // Get days from previous month
    const daysInPrevMonth = new Date(year, month, 0).getDate();
    for (let i = firstDayOfMonth - 1; i >= 0; i--) {
        const day = daysInPrevMonth - i;
        const prevMonth = month === 0 ? 11 : month - 1;
        const prevYear = month === 0 ? year - 1 : year;
        const dayElement = createDayElement(day, prevMonth, prevYear, ['other-month']);
        calendarBody.appendChild(dayElement);
    }

    // Current month days
    const today = new Date();
    for (let day = 1; day <= daysInMonth; day++) {
        const classList = [];
        const currentDayDate = new Date(year, month, day);
        if (
            day === today.getDate() &&
            month === today.getMonth() &&
            year === today.getFullYear()
        ) {
            classList.push('today');
        }
        if (selectedDate &&
            day === selectedDate.getDate() &&
            month === selectedDate.getMonth() &&
            year === selectedDate.getFullYear()
           ) {
            classList.push('selected');
        }

        const dayElement = createDayElement(day, month, year, classList, currentDayDate);
        calendarBody.appendChild(dayElement);
    }

     // Get days from next month to fill the grid
    const totalDaysRendered = firstDayOfMonth + daysInMonth;
    const remainingCells = (7 - (totalDaysRendered % 7)) % 7;
    for (let i = 1; i <= remainingCells; i++) {
        const day = i;
        const nextMonth = month === 11 ? 0 : month + 1;
        const nextYear = month === 11 ? year + 1 : year;
        const dayElement = createDayElement(day, nextMonth, nextYear, ['other-month']);
        calendarBody.appendChild(dayElement);
    }

    updateSelectedDateInfo();
    updateSpeakButtonState();
}

function createDayElement(day, month, year, classList = [], dateObj = null) {
    const dayElement = document.createElement('div');
    dayElement.classList.add('calendar-day', ...classList);
    dayElement.dataset.day = day;
    dayElement.dataset.month = month; // Store 0-indexed month
    dayElement.dataset.year = year;
    dayElement.setAttribute('role', 'gridcell'); // Correct role


    const dayNumber = document.createElement('span');
    dayNumber.classList.add('day-number'); // Add class for specific styling
    dayNumber.textContent = day;
    dayElement.appendChild(dayNumber);

    if (!classList.includes('other-month') && dateObj) {
         dayElement.setAttribute('tabindex', '0'); // Make focusable only if interactive
         dayElement.addEventListener('click', () => selectDate(dayElement, dateObj));
         dayElement.addEventListener('keydown', (e) => {
             if (e.key === 'Enter' || e.key === ' ') {
                 e.preventDefault(); // Prevent space from scrolling
                 selectDate(dayElement, dateObj);
             }
         });
         const longDate = dateObj.toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
         dayElement.setAttribute('aria-label', longDate); // Set accessible label
    } else {
        dayElement.setAttribute('aria-disabled', "true"); // Indicate non-interactive cells
        dayElement.setAttribute('aria-label', `${day} (previous or next month)`); // Basic label for non-interactive
    }

    return dayElement;
}

function selectDate(element, dateObj, announce = true) {
    const prevSelected = calendarBody.querySelector('.selected');
    if (prevSelected) {
        prevSelected.classList.remove('selected');
        prevSelected.removeAttribute('aria-selected');
    }

    element.classList.add('selected');
    element.setAttribute('aria-selected', 'true'); // ARIA state for selection
    selectedDate = dateObj;

    updateSelectedDateInfo(announce);
    updateSpeakButtonState();

    // Don't auto-focus on click, but allow programmatic focus
    // element.focus();
}

function updateSelectedDateInfo(announce = true) {
     if (selectedDate) {
        const options = { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' };
        const dateString = selectedDate.toLocaleDateString('en-US', options);
        selectedDateInfo.textContent = `Selected: ${dateString}`;
        if (announce) {
             // Announce selection change softly
            speak(`Selected ${dateString}`, true); // Use true for non-interrupting speech
        }
    } else {
        selectedDateInfo.textContent = 'Click or tap a date to select it. Use arrow keys to navigate.';
    }
}

// --- Navigation ---
function navigateMonth(offset) {
    // Cancel any ongoing speech before navigating
    if (synth.speaking) {
        synth.cancel();
    }
    currentDate.setMonth(currentDate.getMonth() + offset);
    // Clear selection when changing month view
    selectedDate = null;
    renderCalendar(currentDate);
    // Focus the first interactive day of the new month after rendering
     setTimeout(() => {
        const firstDay = calendarBody.querySelector('.calendar-day:not(.other-month)');
        firstDay?.focus();
     }, 100); // Small delay to ensure DOM is updated
}

prevMonthButton.addEventListener('click', () => navigateMonth(-1));
nextMonthButton.addEventListener('click', () => navigateMonth(1));

// --- Text-to-Speech (TTS) ---

function speak(text, gentle = false) {
    if (!synth || isSpeaking) return; // Don't speak if disabled or already speaking

     if (synth.speaking && !gentle) {
        synth.cancel(); // Stop previous utterance if not gentle
     }

     // Check again after potential cancel
     if (synth.speaking) return;


    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'en-US';
    utterance.rate = 0.95; // Slightly slower for clarity
    utterance.pitch = 1.0;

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
             voiceStatus.textContent = "Sorry, couldn't speak the date.";
        }
    };

    console.log("Speaking:", text);
    try {
        synth.speak(utterance);
    } catch (e) {
        isSpeaking = false;
        console.error("Error calling synth.speak:", e);
        voiceStatus.textContent = "Speech error.";
    }
}


speakDateButton.addEventListener('click', () => {
    if (selectedDate && synth) {
        const options = { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' };
        const dateString = selectedDate.toLocaleDateString('en-US', options);
        // Pronunciation helper
        const pronunciation = `${selectedDate.toLocaleString('en-US', { weekday: 'long' })}, ${selectedDate.toLocaleString('en-US', { month: 'long' })} ${getDayWithOrdinal(selectedDate.getDate())}, ${selectedDate.getFullYear()}.`;

        speak(pronunciation);
    }
});

function getDayWithOrdinal(d) {
    if (d > 3 && d < 21) return d + 'th';
    switch (d % 10) {
        case 1: return d + "st";
        case 2: return d + "nd";
        case 3: return d + "rd";
        default: return d + "th";
    }
}

function updateSpeakButtonState() {
    speakDateButton.disabled = !selectedDate || !synth;
     if (!synth) {
         console.warn("Speech Synthesis not supported in this browser.");
         speakDateButton.title = "Speech Synthesis not supported";
     } else {
          speakDateButton.title = selectedDate ? "Speak the selected date" : "Select a date first";
     }
}


// --- Voice Recognition (VTT) ---
const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;

if (SpeechRecognition) {
    recognition = new SpeechRecognition();
    recognition.continuous = false;
    recognition.lang = 'en-US';
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;

    voiceCommandButton.addEventListener('click', () => {
        if (recognition && !voiceCommandButton.classList.contains('listening')) {
            // Stop any current speech before listening
            if (synth.speaking) {
                 synth.cancel();
            }
            try {
                recognition.start();
                voiceStatus.textContent = 'Listening...';
                voiceCommandButton.classList.add('listening');
                voiceCommandButton.setAttribute('aria-label', 'Stop Listening');
                voiceCommandButton.disabled = true; // Disable temporarily until start confirmed
                 setTimeout(() => voiceCommandButton.disabled = false, 500); // Re-enable shortly after start
            } catch(e) {
                 console.error("Speech recognition error starting:", e);
                 voiceStatus.textContent = 'Error starting voice recognition.';
                 voiceCommandButton.classList.remove('listening');
                 voiceCommandButton.setAttribute('aria-label', 'Activate Voice Command');
                 voiceCommandButton.disabled = false;
            }
        } else if (recognition && voiceCommandButton.classList.contains('listening')) {
             recognition.stop(); // Allow user to stop listening manually
             voiceStatus.textContent = 'Stopping listener...';
        }
    });

    recognition.onstart = () => {
         console.log('Voice recognition started.');
         voiceCommandButton.disabled = false; // Ensure enabled once started
    }

    recognition.onresult = (event) => {
        const command = event.results[event.results.length - 1][0].transcript.trim().toLowerCase();
        voiceStatus.textContent = `Heard: "${command}"`;
        console.log('Voice Command:', command);
        handleVoiceCommand(command);
    };

    recognition.onspeechend = () => {
        recognition.stop(); // Stop recognition when user stops talking
        console.log('Speech ended.');
         // Status update handled in onend or onresult
    };

    recognition.onend = () => {
        voiceCommandButton.classList.remove('listening');
        voiceCommandButton.disabled = false;
        voiceCommandButton.setAttribute('aria-label', 'Activate Voice Command');
        // Clear status after a delay if it's just 'Listening...' or 'Processing...'
        setTimeout(() => {
             if (['Listening...', 'Processing...', 'Stopping listener...'].includes(voiceStatus.textContent)) {
                 voiceStatus.textContent = '';
             }
         }, 2500);
         console.log('Recognition ended.');
    };


    recognition.onerror = (event) => {
        console.error('Speech recognition error:', event.error);
        let errorMsg = `Error: ${event.error}`;
        if (event.error === 'no-speech') {
             errorMsg = 'No speech detected. Please try again.';
        } else if (event.error === 'audio-capture') {
             errorMsg = 'Microphone error. Please check connection and permissions.';
        } else if (event.error === 'not-allowed') {
             errorMsg = 'Permission denied for microphone access.';
             // Consider disabling the button permanently or prompting user
             voiceCommandButton.disabled = true;
             voiceCommandButton.title = "Microphone access denied";
        } else if (event.error === 'service-not-allowed') {
             errorMsg = 'Speech recognition service denied. Check browser settings.';
             voiceCommandButton.disabled = true;
             voiceCommandButton.title = "Speech service denied";
        } else if (event.error === 'network') {
            errorMsg = 'Network error during speech recognition.';
        } else if (event.error === 'aborted') {
             errorMsg = 'Listening stopped.'; // User likely stopped it manually or via onspeechend
        }

        voiceStatus.textContent = errorMsg;
        voiceCommandButton.classList.remove('listening');
        // Don't disable button for transient errors like 'no-speech' or 'aborted'
        if (!['no-speech', 'aborted'].includes(event.error)) {
             voiceCommandButton.disabled = false;
        }
        voiceCommandButton.setAttribute('aria-label', 'Activate Voice Command');
    };

} else {
    console.warn("Speech Recognition not supported in this browser.");
    voiceCommandButton.disabled = true;
    voiceCommandButton.title = "Voice commands not supported in this browser";
    voiceStatus.textContent = 'Voice commands not available.';
}

function handleVoiceCommand(command) {
     if (command.includes('next month')) {
        nextMonthButton.click();
        speak("Showing next month.", true);
    } else if (command.includes('previous month') || command.includes('last month')) {
        prevMonthButton.click();
        speak("Showing previous month.", true);
    } else if (command.includes('next year')) {
         navigateMonth(12);
         speak(`Showing ${currentDate.getFullYear()}.`, true);
    } else if (command.includes('previous year') || command.includes('last year')) {
         navigateMonth(-12);
         speak(`Showing ${currentDate.getFullYear()}.`, true);
    } else if (command.includes('select') || command.includes('choose') || command.includes('go to')) {
        const date = parseDateFromCommand(command);
        if (date) {
            // Check if the parsed date is in the currently displayed month/year
            const targetMonth = date.getMonth();
            const targetYear = date.getFullYear();

            if(targetYear === currentDate.getFullYear() && targetMonth === currentDate.getMonth()) {
                // Already in the correct view
                const dayElement = calendarBody.querySelector(`.calendar-day[data-day="${date.getDate()}"]:not(.other-month)`);
                if (dayElement) {
                    selectDate(dayElement, date); // Announce handled by selectDate
                    dayElement.focus(); // Focus the selected date
                } else {
                     const msg = `Could not find day ${date.getDate()} in the current view.`;
                     voiceStatus.textContent = msg;
                     speak(msg);
                }
            } else {
                 // Navigate to the target month/year first
                 currentDate = new Date(targetYear, targetMonth, 1); // Go to the start of the target month
                 const monthName = currentDate.toLocaleString('default', { month: 'long' });
                 speak(`Navigating to ${monthName} ${targetYear}.`, true);
                 renderCalendar(currentDate);

                 setTimeout(() => {
                      const dayElement = calendarBody.querySelector(`.calendar-day[data-day="${date.getDate()}"]:not(.other-month)`);
                      if (dayElement) {
                            selectDate(dayElement, date); // Announce handled by selectDate
                            dayElement.focus(); // Focus the selected date
                      } else {
                           const msg = `Navigated, but could not find day ${date.getDate()}.`;
                           voiceStatus.textContent = msg;
                           speak(msg);
                           // Focus first day as fallback
                           calendarBody.querySelector('.calendar-day:not(.other-month)')?.focus();
                      }
                 }, 200); // Slightly longer delay to allow rendering and speech queue
            }

        } else {
             const msg = `Sorry, I couldn't understand the date in "${command}". Please try saying the month and day, like 'select July 4th'.`;
             voiceStatus.textContent = msg;
             speak(msg);
        }
    } else if (command.includes('speak date') || command.includes('read date') || command.includes('what is selected')) {
        if (selectedDate) {
            speakDateButton.click();
        } else {
            const msg = 'No date is currently selected.';
            voiceStatus.textContent = msg;
            speak(msg);
        }
    } else if (command.includes('today') || command.includes("what's today") || command.includes('go to today')) {
         const today = new Date();
         const targetMonth = today.getMonth();
         const targetYear = today.getFullYear();

         if(targetYear === currentDate.getFullYear() && targetMonth === currentDate.getMonth()) {
              // Already in the correct view
              const todayElement = calendarBody.querySelector('.today');
              if(todayElement){
                 selectDate(todayElement, new Date(targetYear, targetMonth, today.getDate()));
                 todayElement.focus();
              }
         } else {
              // Navigate to today's month
              currentDate = new Date(targetYear, targetMonth, 1);
              speak("Going to today's month.", true);
              renderCalendar(currentDate);
              setTimeout(() => {
                  const todayElement = calendarBody.querySelector('.today');
                  if(todayElement){
                     selectDate(todayElement, new Date(targetYear, targetMonth, today.getDate()));
                     todayElement.focus();
                  } else {
                      // Should not happen if render is correct, but handle anyway
                      calendarBody.querySelector('.calendar-day:not(.other-month)')?.focus();
                  }
              }, 200);
         }
    }
    else {
        const msg = `Unknown command: "${command}". Try commands like 'next month', 'select July 4th', or 'speak date'.`;
        voiceStatus.textContent = msg;
        speak(msg, true); // Speak gently as it's just feedback
    }
}


// Improved date parsing - still basic but handles more cases
function parseDateFromCommand(command) {
    const monthNames = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
    let day = null;
    let month = -1; // Use -1 to indicate not found yet
    let year = currentDate.getFullYear(); // Default to current year

    // Remove command words
    command = command.replace(/select|choose|go to|the/g, '').trim();

    // Match month name
    monthNames.forEach((name, index) => {
        if (command.includes(name)) {
            month = index;
            command = command.replace(name, '').trim(); // Remove month to isolate day/year
        }
    });

    // Match day (e.g., "15th", "1st", "22nd", "3rd", "fifteen", "twenty second")
    const dayMatch = command.match(/(\d{1,2})(?:st|nd|rd|th)?/);
     // Basic word-to-number mapping (can be expanded)
     const numberWords = { "first": 1, "second": 2, "third": 3, "fourth": 4, "fifth": 5, "sixth": 6, "seventh": 7, "eighth": 8, "ninth": 9, "tenth": 10 }; // Add more as needed
     let dayWordFound = false;
     for (const word in numberWords) {
        if (command.includes(word)) {
            day = numberWords[word];
            command = command.replace(word, '').trim();
            dayWordFound = true;
            break;
        }
     }

    if (dayMatch && !dayWordFound) {
        day = parseInt(dayMatch[1], 10);
        // Remove the matched day part
         command = command.replace(dayMatch[0], '').trim();
    }


     // Match year (4 digits) - check remaining string
    const yearMatch = command.match(/\b(\d{4})\b/);
     if (yearMatch) {
        year = parseInt(yearMatch[1], 10);
     }

     // If month wasn't specified, default to current view's month
     if (month === -1) {
         month = currentDate.getMonth();
         // If only day is given, and it seems like it passed in current month, maybe it's next month?
         // Basic logic: If specified day < current day in the current month, assume next month
         // This is ambiguous, could be refined based on user feedback or more context.
         // Example: If it's July 20th, and user says "select the 5th", assume *next* month's 5th?
         // For now, we'll stick to the current/specified month unless year changes things.
         // if (day !== null && day < currentDate.getDate() && year === currentDate.getFullYear()) {
         //    month = (month + 1) % 12;
         //    if (month === 0) year++; // Increment year if month wrapped around
         //    console.log("Assuming next month for past day reference.");
         // }
     }


    if (day !== null && month !== -1 && day > 0 && day <= 31) { // Basic validation
        const daysInParsedMonth = new Date(year, month + 1, 0).getDate();
        if (day <= daysInParsedMonth) {
           console.log(`Parsed Date: Year=${year}, Month=${month}, Day=${day}`);
           return new Date(year, month, day);
        } else {
             console.warn(`Day ${day} is invalid for ${monthNames[month]} ${year}`);
             voiceStatus.textContent = `Day ${day} is invalid for ${monthNames[month]} ${year}.`;
             return null;
        }
    }

     console.warn(`Could not parse valid date from: "${command}" - Result: d=${day}, m=${month}, y=${year}`);
    return null;
}


// --- Keyboard Navigation ---
calendarBody.addEventListener('keydown', (e) => {
    const focusedElement = document.activeElement;
    if (!focusedElement || !focusedElement.classList.contains('calendar-day')) return;
    if (focusedElement.classList.contains('other-month')) return; // Ignore nav on greyed days

    const currentDay = parseInt(focusedElement.dataset.day);
    const currentMonth = parseInt(focusedElement.dataset.month);
    const currentYear = parseInt(focusedElement.dataset.year);

    let targetDate = new Date(currentYear, currentMonth, currentDay);
    let preventDefault = true; // Prevent default for most keys

    switch (e.key) {
        case 'ArrowUp':
            targetDate.setDate(targetDate.getDate() - 7);
            break;
        case 'ArrowDown':
             targetDate.setDate(targetDate.getDate() + 7);
            break;
        case 'ArrowLeft':
             // If first day of month, go to previous month's last day (handled below)
             targetDate.setDate(targetDate.getDate() - 1);
            break;
        case 'ArrowRight':
             // If last day of month, go to next month's first day (handled below)
             targetDate.setDate(targetDate.getDate() + 1);
            break;
        case 'PageUp':
             navigateMonth(e.shiftKey ? -12 : -1); // Shift+PgUp = Prev Year
             return; // Exit early as navigateMonth handles focus
        case 'PageDown':
            navigateMonth(e.shiftKey ? 12 : 1); // Shift+PgDown = Next Year
            return; // Exit early
        case 'Home': // Go to the first day of the current month view
             targetDate = new Date(currentDate.getFullYear(), currentDate.getMonth(), 1);
             break;
        case 'End': // Go to the last day of the current month view
            const daysInMonth = new Date(currentDate.getFullYear(), currentDate.getMonth() + 1, 0).getDate();
            targetDate = new Date(currentDate.getFullYear(), currentDate.getMonth(), daysInMonth);
            break;
        default:
            preventDefault = false; // Don't prevent default for other keys (like Enter/Space handled elsewhere)
            return;
    }

    if (preventDefault) {
        e.preventDefault(); // Prevent scrolling etc.
    }

    // Check if navigation crossed month/year boundaries
    const targetMonth = targetDate.getMonth();
    const targetYear = targetDate.getFullYear();

    if (targetYear !== currentDate.getFullYear() || targetMonth !== currentDate.getMonth()) {
        // Navigate month/year and focus the target date
        currentDate = new Date(targetYear, targetMonth, 1);
        renderCalendar(currentDate);
        setTimeout(() => {
            const targetDay = targetDate.getDate();
            const newTargetElement = calendarBody.querySelector(`.calendar-day[data-day="${targetDay}"]:not(.other-month)`);
            newTargetElement?.focus();
        }, 100);
    } else {
        // Find and focus target element within the current view
        const targetElement = calendarBody.querySelector(`.calendar-day[data-day="${targetDate.getDate()}"]:not(.other-month)`);
        targetElement?.focus();
    }
});

// --- Initial Setup ---
renderCalendar(currentDate);
// Ensure initial focus is reasonable, e.g., the first day or today if visible
setTimeout(() => {
    const todayElement = calendarBody.querySelector('.today');
    const firstDay = calendarBody.querySelector('.calendar-day:not(.other-month)');
    (todayElement || firstDay)?.focus();
}, 100);