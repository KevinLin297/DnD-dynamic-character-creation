import './Create.css';
import React from 'react';

// dnd character creation
// generate str, dex, con, int, wis, cha
// race, class/level, alignement, background, personality traits, ideals, bonds, flaws
// traits 
// speed - 30 base + race modifiers
// saving throws - prof bonus + d20 + ability modifier // fow just ability mod for now or maybe not now
// prof bonus = 2 at level 1, +  1 per every 4 levels, capped at 17 // for now no 
// skills = ability mod +  prof bonus if proficient // for now just based off ability mod

export default function Create() {

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    console.log('Form submitted');
    console.log('Form data:', new FormData(event.currentTarget));
  }

  return (
    <>
      <section className="create_header">
        <h2>Character Creation</h2>
        <p>
          Welcome to the character creation page! Here, you can create and customize your own unique character for your Dungeons & Dragons adventures. Whether you're a seasoned player or new to the game, our character creation tool will guide you through the process step by step.
        </p>
        <p>
          Start by choosing your character
          and class, then customize their appearance, background, and abilities. You can also select equipment and spells to make your character truly your own. Once you're satisfied with your creation, you can save it and use it in your next D&D campaign!
        </p>
      </section>
      
      <section className="create_form">
        <div className="create_appearance">
          <h3>Appearance</h3>
          <p>
            Customize your character's appearance by selecting their race, class, and background. You can also choose their physical features, such as hair color, eye color, and height.
          </p>
          <div className="appearance_display">
            <p> Character Appearance Display - can use gpt image generation/ might be removed</p>
          </div>
        </div>


        <div className="Background_display">
          <h3>Character Info</h3>
          <p>
            Fill out the form below to create your character's information. Any non-filled fields will be auto generated as befitting any present fields.
          </p>
          <p>
            Any invalidations in character level in relation to hp or ability modifiers will issue a warning prior to generation.
          </p>
          <form onSubmit={handleSubmit} className="form">
              <div className='character_form_grid'>
                <label style={{alignContent: 'center'}}>Character Name:</label>
                <input className='form_input' type="text" id="name" name="name"/>
  
                <label style={{alignContent: 'center'}}>Character Race 1:</label>
                <input className='form_input' type="text" id="race1" name="race1"/>


                <label style={{alignContent: 'center'}}>Character Strength:</label>
                <input className='form_input' type="number" id="strength" name="strength"/>

                <label style={{alignContent: 'center'}}>Character Race 2:</label>
                <input className='form_input' type="text" id="race2" name="race2"/>

                <label style={{alignContent: 'center'}}>Character Dexterity:</label>
                <input className='form_input' type="number" id="dexterity" name="dexterity"/>

                <label style={{alignContent: 'center'}}>Character Title:</label>
                <input className='form_input' type="text" id="title" name="title"/>

                <label style={{alignContent: 'center'}}>Character Constitution:</label>
                <input className='form_input' type="number" id="constitution" name="constitution"/>

                <label style={{alignContent: 'center'}}>Character Class:</label>
                <select className='form_input' id="class" name="class">
                  <option value="" defaultChecked>Randomize</option>
                  <option value="fighter">Fighter</option>
                  <option value="wizard">Wizard</option>
                  <option value="rogue">Rogue</option>
                </select>

                <label style={{alignContent: 'center'}}>Character Intelligence:</label>
                <input className='form_input' type="number" id="intelligence" name="intelligence"/>

                <label style={{alignContent: 'center'}}>Character Alignment:</label>
                <select className='form_input' name="alignment" id="alignment">
                  <option value="" defaultChecked>Randomize</option>
                  <option value="lawful_good">Lawful Good</option>
                  <option value="neutral_good">Neutral Good</option>
                  <option value="chaotic_good">Chaotic Good</option>
                  <option value="lawful_neutral">Lawful Neutral</option>
                  <option value="true_neutral">True Neutral</option>
                  <option value="chaotic_neutral">Chaotic Neutral</option>
                  <option value="lawful_evil">Lawful Evil</option>
                  <option value="neutral_evil">Neutral Evil</option>
                  <option value="chaotic_evil">Chaotic Evil</option>
                </select>

                <label style={{alignContent: 'center'}}>Character Wisdom:</label>
                <input className='form_input' type="number" id="wisdom" name="wisdom"/>

                <label style={{alignContent: 'center'}}>Character HP:</label>
                <input className='form_input' type="number" id="hp" name="hp"/>

                <label style={{alignContent: 'center'}}>Character Charisma:</label>
                <input className='form_input' type="number" id="charisma" name="charisma"/>

                <label style={{alignContent: 'center'}}>Character Level:</label>
                <input className='form_input' type="number" id="level" name="level"/>
              </div>
              <div style = {{display: 'flex', flexDirection: 'row', justifyContent: 'center', marginTop: '20px', gap: '20px'}}>
                <button type="submit" className='button'>submit</button>
                <button type="reset" className='button'>reset</button>
              </div>

              <div className="long_input_display">
                <h3>Context Building</h3>
              </div>
          </form>
        </div>



      </section>
    </>
  )
}   

