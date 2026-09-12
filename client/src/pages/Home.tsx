import useProfile from '../hooks/useProfile'
import LoadingModal from '../components/loading_modal.tsx';
import { Link } from 'react-router-dom';
import './Home.css';

export default function Home() {
    const { username, loading } = useProfile();

    return (
        <div className="home-page">
            <section id="home" className="home-hero">
                <p className="home-eyebrow">Your adventuring workshop</p>
                <h1>Welcome{username ? `, ${username}` : ''}!</h1>
                <p className="home-intro">
                    Create memorable Dungeons & Dragons characters, shape their stories, and keep every hero ready for the next campaign.
                </p>
            </section>

            <section className="home-actions" aria-labelledby="home-actions-heading">
                <h2 id="home-actions-heading">Where would you like to begin?</h2>
                <div className="home-card-grid">
                    <article className="home-card">
                        <h3>Create a character</h3>
                        <p>Build a new adventurer, choose their details, and generate the pieces you want help with.</p>
                        <Link className="home-card-link" to="/create">Start creating</Link>
                    </article>

                    <article className="home-card">
                        <h3>View your characters</h3>
                        <p>Return to saved characters to review their stories, make updates, or manage your roster.</p>
                        <Link className="home-card-link" to="/char_list">Open character list</Link>
                    </article>
                </div>
            </section>

            <LoadingModal isOpen={loading} description="Loading profile..." />
        </div>
    )
}
