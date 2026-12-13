# ProtoBot for Scratch (TurboWarp)

Program the ProtoBot with Scratch blocks over Bluetooth. Works with the official
firmware, nothing to flash.

Needs Chrome or Edge (Windows, macOS, Linux, Android, ChromeOS). iPhone/iPad,
Firefox and Safari have no Web Bluetooth.

## Install

Download `protobot-extension.js` (and `protobot-example.sb3` if you want the example).

**1.** Open https://turbowarp.org/editor in Chrome or Edge and click **Add Extension**
(bottom left).

![Add Extension](images/steps1.png)

**2.** Search for "custom" and pick **Custom Extension**.

![Custom Extension](images/steps2.png)

**3.** Choose the **Files** tab and tick **Run without sandbox** (needed for Bluetooth).

![Run without sandbox](images/steps3.png)

**4.** Select `protobot-extension.js`, click **Open**, then **Load**.

![Select the extension file](images/steps4.png)

**5.** The orange **ProtoBot** category appears with all the blocks. Click
**Connect ProtoBot** and pick your robot.

![ProtoBot blocks](images/steps5.png)

## Open the example

**6.** File -> **Load from your computer**.

![Load from your computer](images/steps6.png)

**7.** Select `protobot-example.sb3`.

![Select the example](images/steps7.png)

**8.** The example opens. Click the green flag, then **Connect ProtoBot**.

![Example loaded](images/steps8.png)

The example project contains its own copy of the extension, so it can also be opened
directly (step 6) without steps 1-5.

## Blocks

| Block | What it does |
|---|---|
| Connect ProtoBot / connected? | connect over Bluetooth |
| drive forward/backward for _ s | drive, then stop |
| turn left/right for _ s | spin on the spot, then stop |
| move with x _ y _ | joystick, -100..100 (0, 0 stops) |
| stop | stop driving and drawing (the red stop sign does too) |
| set speed slow/medium/fast | driving speed |
| draw circle/triangle/square/figure 8 size _ and wait | built-in shapes |
| set eyes to (colour) | eye colour, black = off |
| bumper mode on/off | built-in bumper mode |
| heading | compass heading in degrees |
| battery % | battery level |

## Example

Open `protobot-example.sb3`, click the green flag, then **Connect ProtoBot**.

**Start here:** the robot sprite asks you to connect, then says when it is ready.

![Connect script](images/connected.png)

**Battery and heading:** the sprite shows the battery level and turns with the robot.

![Battery and heading](images/battery.png)

**Drive with the arrow keys:** the robot drives while a key is held and stops when you let go.

![Arrow keys](images/arrows.png)

**Your own programs:** a short route with eye colour, speed, driving, turning and a
shape. Space draws a square. Change the blocks and see what the robot does.

![Programs](images/programs.png)
