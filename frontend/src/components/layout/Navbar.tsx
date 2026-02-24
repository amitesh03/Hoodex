"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { ConnectButton } from "@rainbow-me/rainbowkit";

const NAV_LINKS = [
    { href: "/", label: "Markets" },
    { href: "/trade/TSLA", label: "Trade" },
    { href: "/pool", label: "Pool" },
    { href: "/portfolio", label: "Portfolio" },
    { href: "/leaderboard", label: "Leaderboard" },
];

export function Navbar() {
    const pathname = usePathname();

    return (
        <header className="navbar">
            <div className="navbar-inner">
                <Link href="/" className="navbar-logo">
                    <span className="logo-icon">🦊</span>
                    <span className="logo-text">HoodEx</span>
                </Link>

                <nav className="navbar-links">
                    {NAV_LINKS.map((link) => {
                        const isActive =
                            link.href === "/"
                                ? pathname === "/"
                                : pathname.startsWith(link.href.split("/")[1] ? `/${link.href.split("/")[1]}` : link.href);
                        return (
                            <Link
                                key={link.href}
                                href={link.href}
                                className={`nav-link ${isActive ? "nav-link-active" : ""}`}
                            >
                                {link.label}
                            </Link>
                        );
                    })}
                </nav>

                <div className="navbar-wallet">
                    <ConnectButton
                        chainStatus="icon"
                        showBalance={false}
                        accountStatus="address"
                    />
                </div>
            </div>
        </header>
    );
}
