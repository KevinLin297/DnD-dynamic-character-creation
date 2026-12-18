import { useProfileQuery } from '../hooks/useProfile'
import LoadingModal from '../components/loading_modal.tsx';
import { Link } from 'react-router-dom';
import './Home.css';

export default function Home() {
    const { username, loading, isError } = useProfileQuery();

    return (
        <div className="home-page">
            <section id="home" className="home-hero">
                <p className="home-eyebrow">Your character manager</p>
                <h1>Welcome{username ? `, ${username}` : ''}!</h1>
                {isError && <p role="alert">Your profile could not be loaded. Please try again later.</p>}
                <p className="home-intro">
                    Create and manage your Dungeons & Dragons players and NPCs in separate, focused lists.
                </p>
                <Link className="home-card-link" to="/session">Host or join a session</Link>
            </section>

            <section className="home-actions" aria-labelledby="home-actions-heading">
                <h2 id="home-actions-heading">Where would you like to begin?</h2>
                <div className="home-card-grid">
                    <article className="home-card">
                        <h3>Create a player</h3>
                        <p>Build a player character, choose their details, and generate the pieces you want help with.</p>
                        <Link className="home-card-link" to="/create">Create player</Link>
                    </article>

                    <article className="home-card">
                        <h3>View your players</h3>
                        <p>Review, edit, or remove the player characters in your roster.</p>
                        <Link className="home-card-link" to="/char_list">Open player list</Link>
                    </article>

                    <article className="home-card">
                        <h3>Create an NPC</h3>
                        <p>Build an ally, neutral character, or enemy without mixing it into your player roster.</p>
                        <Link className="home-card-link" to="/create-npc">Create NPC</Link>
                    </article>

                    <article className="home-card">
                        <h3>View your NPCs</h3>
                        <p>Review, edit, or remove your saved non-player characters.</p>
                        <Link className="home-card-link" to="/npc_list">Open NPC list</Link>
                    </article>
                </div>
            </section>

            <LoadingModal isOpen={loading} description="Loading profile..." />
        </div>
    )
}
